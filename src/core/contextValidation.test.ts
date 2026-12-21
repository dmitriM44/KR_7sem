import { test } from "node:test";
import assert from "node:assert/strict";

import { parse } from "./grammar";
import { collectVariables } from "./astUtils";
import { evaluate } from "./evaluator";
import { MissingVariableError } from "./errors";
import { optimize } from "./optimizer";
import { ASTNode } from "./ast";

test("collectVariables: extracts unique sorted identifiers from AST", () => {
  assert.deepEqual(collectVariables(parse("vip && total >= 10000")), ["total", "vip"]);
  assert.deepEqual(collectVariables(parse("order_total > 5000")), ["order_total"]);
  assert.deepEqual(collectVariables(parse("1 + 2")), []);
});

test("evaluate: missing variable throws MissingVariableError with details", () => {
  const ast = parse("vip && total >= 10000");
  assert.throws(
    () => evaluate(ast, { order_total: 6000 }),
    (err: unknown) => {
      assert.ok(err instanceof MissingVariableError);
      assert.equal(err.code, "MISSING_VARIABLE");
      assert.equal(err.variable, "vip"); // left side of && evaluated first
      assert.deepEqual(err.provided, ["order_total"]);
      return true;
    },
  );
});

test("optimize: semantic equivalence on edge contexts (short-circuit, comparisons)", () => {
  const cases: Array<{ expr: string; contexts: Array<Record<string, any>> }> = [
    { expr: "x > 5 && x > 3", contexts: [{ x: 2 }, { x: 4 }, { x: 6 }] },
    { expr: "true && y", contexts: [{ y: true }, { y: false }, { y: 0 }, { y: 1 }] },
    { expr: "false || y", contexts: [{ y: true }, { y: false }, { y: "yes" }] },
    { expr: "(a + 1) - (a + 1)", contexts: [{ a: 0 }, { a: 5 }, { a: -3 }] },
  ];
  for (const c of cases) {
    const original = parse(c.expr);
    const optimized = optimize(original);
    for (const ctx of c.contexts) {
      assert.deepEqual(evaluate(optimized, ctx), evaluate(original, ctx), `${c.expr} ctx=${JSON.stringify(ctx)}`);
    }
  }
});

test("evaluate: identifiers resolve only to own context properties", () => {
  for (const name of ["toString", "constructor", "__proto__", "vip"]) {
    assert.throws(() => evaluate(parse(name), Object.create({ vip: true })), MissingVariableError);
  }
  const context = JSON.parse('{"__proto__":3,"constructor":null,"toString":"yes"}');
  assert.equal(evaluate(parse("__proto__"), context), 3);
  assert.equal(evaluate(parse("constructor"), context), null);
  assert.equal(evaluate(parse("toString"), context), "yes");
});

test("evaluate: enforces step limit on deep AST", () => {
  let node: ASTNode = { type: "Literal", value: 1 };
  for (let i = 0; i < 300; i++) {
    node = { type: "BinaryExpression", operator: "+", left: node, right: { type: "Literal", value: 1 } };
  }
  assert.throws(() => evaluate(node, {}, { maxSteps: 100 }), /Execution step limit exceeded/);
});
