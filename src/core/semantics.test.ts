import { test } from "node:test";
import assert from "node:assert/strict";

import { ASTNode, BINARY_OPERATORS } from "./ast";
import { MissingVariableError } from "./errors";
import { evaluate } from "./evaluator";
import { parse } from "./grammar";
import { optimize } from "./optimizer";
import { parse as referenceParse } from "./parser";

type Context = Record<string, unknown>;

function outcome(ast: ASTNode, context: Context) {
  try {
    return { value: evaluate(ast, context) };
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    const details = error instanceof MissingVariableError
      ? { code: error.code, variable: error.variable, required: error.required, provided: error.provided }
      : {};
    return { error: { name: error.name, message: error.message, ...details } };
  }
}

function assertEquivalent(original: ASTNode, optimized: ASTNode, context: Context, label: string): void {
  const before = outcome(original, context);
  const after = outcome(optimized, context);
  if ("value" in before && "value" in after) {
    assert.equal(after.value, before.value, label);
  } else {
    assert.deepEqual(after, before, label);
  }
}

test("DSL values and errors before and after optimization", () => {
  const object = { label: "vip" };
  const cases: Array<[string, Context, unknown]> = [
    ["false && missing", {}, false],
    ["true || missing", {}, true],
    ["null && missing", {}, null],
    ["'' && missing", {}, ""],
    ["(0 / 0) && missing", {}, NaN],
    ["'vip' || missing", {}, "vip"],
    ["x && true", { x: "vip" }, true],
    ["x || false", { x: 0 }, false],
    ["a && a", { a: object }, object],
    ["a && a", { a: -0 }, -0],
    ["a || a", { a: NaN }, NaN],
    ["x == x", { x: NaN }, false],
    ["x === x", { x: NaN }, false],
    ["x <= x", { x: NaN }, false],
    ["(x+1)-(x+1)", { x: "item" }, NaN],
    ["(x+1)-(x+1)", { x: Infinity }, NaN],
    ["(0 / 0) == (0 / 0)", {}, false],
    ["x / x", { x: 0 }, NaN],
    ["7 / 0", {}, Infinity],
    ["7 / (0 / (0 - 1))", {}, -Infinity],
    ["7 / false", {}, Infinity],
    ["0 / null", {}, NaN],
    ["7 % 0", {}, NaN],
    ["0 / (0 - 1)", {}, -0],
    ["(x && (0 / (0 - 1))) || (x && 0)", { x: true }, 0],
    ["'10' + 2", {}, "102"],
    ["'10' - true", {}, 9],
    ["'10' < 2", {}, false],
    ["'10' < '2'", {}, true],
    ["'0' == false", {}, true],
    ["'0' === false", {}, false],
    ["null == 0", {}, false],
    ["a == 0", { a: [] }, true],
  ];
  for (const [code, context, expected] of cases) {
    const original = parse(code);
    assert.equal(evaluate(original, context), expected, code);
    assert.equal(evaluate(optimize(original), context), expected, code);
  }
});

test("optimization preserves the first observed error and skips unreachable reads", () => {
  const cases: Array<[string, Context, string]> = [
    ["left + right", {}, "left"],
    ["true && missing", {}, "missing"],
    ["false || missing", {}, "missing"],
    ["x == x", {}, "x"],
    ["a && a", {}, "a"],
    ["(x+1)-(x+1)", {}, "x"],
    ["(false && skipped) || reachable", {}, "reachable"],
    ["x > 3 && missing && x > 5", { x: 4 }, "missing"],
    ["x > 5 || missing || x > 3", { x: 4 }, "missing"],
  ];
  for (const [code, context, variable] of cases) {
    for (const tree of [parse(code), optimize(parse(code))]) {
      assert.throws(() => evaluate(tree, context),
        (error) => error instanceof MissingVariableError && error.variable === variable, code);
    }
  }
  const context = { x: { toString: null, valueOf: null } };
  const original = parse("((x + 1) > 0) && ((x + 1) > 0)");
  assert.throws(() => evaluate(original, context), TypeError);
  assertEquivalent(original, optimize(original), context, "JSON object without primitive conversion");
});

test("seeded DSL corpus: parser agreement, semantic equivalence and fixed point", () => {
  const seed = 0x5eed2026;
  let state = seed;
  function pick<T>(items: readonly T[]): T {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return items[(state >>> 0) % items.length];
  }

  const atoms = ["a", "b", "c", "missing", "0", "1", "2.5", "null", "true", "false", "''", "'0'", "'yes'"];
  function expression(depth: number): string {
    if (depth === 0 || pick([true, false, false])) return pick(atoms);
    const left = expression(depth - 1);
    const operator = pick(BINARY_OPERATORS);
    const right = pick([true, false, false, false]) ? left : expression(depth - 1);
    return `(${left} ${operator} ${right})`;
  }

  const values: readonly unknown[] = [0, -0, 1, -3, NaN, Infinity, -Infinity, false, true, null, "", "0", "6", "vip",
    [], [1], { a: 1 }, { toString: null, valueOf: null }];
  const contexts: Context[] = [{}, { a: true, b: false, c: null }];
  for (let i = 0; i < 22; i++) {
    const context: Context = {};
    for (const name of ["a", "b", "c", "missing"]) {
      if (pick([true, true, true, false])) context[name] = pick(values);
    }
    contexts.push(context);
  }

  for (let i = 0; i < 600; i++) {
    const operator = BINARY_OPERATORS[i % BINARY_OPERATORS.length];
    const left = expression(4);
    const right = i % 5 === 0 ? left : expression(4);
    const code = `${left} ${operator} ${right}`;
    const original = parse(code);
    assert.deepEqual(original, referenceParse(code), code);
    const optimized = optimize(original);
    assert.equal(optimize(optimized), optimized, code);
    for (const [index, context] of contexts.entries()) {
      assertEquivalent(original, optimized, context, `seed=${seed}, case=${i}, context=${index}: ${code}`);
    }
  }
});
