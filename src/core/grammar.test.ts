import { test } from "node:test";
import assert from "node:assert/strict";

import { evaluate } from "./evaluator";
import { parse as oldParse } from "./parser";
import defaultGrammar from "./grammar/default-grammar.json";
import {
  createParserFromDefinition, createTableDrivenParser, getCurrentGrammarVersion,
  parse as newParse, setCurrentGrammar, validateGrammarDefinition,
} from "./grammar";

test("grammar: new parser parses order_total > 5000 correctly", () => {
  assert.deepEqual(newParse("order_total > 5000"), {
    type: "BinaryExpression",
    operator: ">",
    left: { type: "Identifier", name: "order_total" },
    right: { type: "Literal", value: 5000 },
  });
});

test("grammar: old and new parser give same AST on compatible rules", () => {
  const cases = [
    "order_total > 5000",
    "1 + 2 * 3",
    "(1 + 2) * 3",
    "status == \"active\"",
    "vip && total >= 100",
    "a || b && c",
    "x != 10",
    "x === 10",
    "n % 2 == 0",
    "false || true && 2 >= 1 != null",
    "x!==y===z",
    "10-3-2",
    '  _x12 == "true" && trueish != null  ',
    "'1+2' + '3'",
    "001.25 / 10 % 2",
  ];
  for (const expr of cases) {
    assert.deepEqual(newParse(expr), oldParse(expr), `AST differs for: ${expr}`);
  }
  assert.equal(evaluate(newParse("10-3-2"), {}), 5);
});

test("grammar: invalid definition produces clear validation error", () => {
  const bad = { ...defaultGrammar, precedence: [] };
  const result = validateGrammarDefinition(bad);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes("precedence")), `errors: ${result.errors.join(", ")}`);

  assert.throws(
    () => createParserFromDefinition(bad),
    /Invalid grammar definition: .*precedence/,
  );
});

test("grammar: rejects unsupported tokens and identifier patterns", () => {
  for (const definition of [
    { ...defaultGrammar, precedence: [{ operators: ["**"] }] },
    { ...defaultGrammar, grouping: { left: "((", right: ")" } },
    { ...defaultGrammar, grouping: { left: "(", right: "(" } },
    { ...defaultGrammar, grouping: { left: "+", right: ")" } },
    { ...defaultGrammar, grouping: { left: "'", right: ")" } },
    ...["", "a*", "(a+)+", "[a-z]*", "[a-z]|[0-9]", "[z-a]"].map((pattern) => ({
      ...defaultGrammar, identifier: { pattern },
    })),
    ...[["yes"], ["true", "true"]].map((booleanKeywords) => ({
      ...defaultGrammar, literals: { ...defaultGrammar.literals, booleanKeywords },
    })),
  ]) {
    assert.equal(validateGrammarDefinition(definition).ok, false);
    assert.throws(() => createTableDrivenParser(definition), /Invalid grammar definition/);
  }
});

test("grammar: custom precedence, brackets, identifier pattern and keywords", () => {
  const definition = {
    ...defaultGrammar,
    grouping: { left: "[", right: "]" },
    identifier: { pattern: "[a-z]+" },
    literals: { ...defaultGrammar.literals, string: false, booleanKeywords: ["true"] },
    precedence: [{ operators: ["*"] }, { operators: ["+"] }],
  };
  const parse = createParserFromDefinition(definition);
  assert.equal(evaluate(parse("1 + 2 * 3"), {}), 9);
  assert.equal(evaluate(parse("1 + [2 * 3]"), {}), 7);
  assert.deepEqual(parse("true"), { type: "Literal", value: true });
  assert.deepEqual(parse("null"), { type: "Identifier", name: "null" });
  assert.throws(() => parse("fooBar"), /Invalid identifier .*position 0/);
  assert.throws(() => parse("1 - 2"), /Unknown character .*position 2/);
  assert.throws(() => parse("'foo'"), /Unknown character .*position 0/);
  definition.precedence.reverse();
  definition.grouping.left = "{";
  assert.equal(evaluate(parse("[1 + 2 * 3]"), {}), 9);
});

test("grammar: failed activation preserves the current parser and version", () => {
  const before = getCurrentGrammarVersion();
  assert.throws(() => setCurrentGrammar({ ...defaultGrammar, identifier: { pattern: "a*" } }, before + 1),
    /Invalid grammar definition/);
  assert.equal(getCurrentGrammarVersion(), before);
  assert.equal(evaluate(newParse("1 + 2 * 3"), {}), 7);
});

test("both parsers reject malformed and trailing input", () => {
  for (const parse of [newParse, oldParse]) {
    for (const code of ["", "a b", "1.2.3", "1e3", "-1", "x == ", "()", "(x", "x)", "a ====", "'open"]) {
      assert.throws(() => parse(code), Error, code);
    }
  }
});

test("grammar: duplicate operator is rejected with clear error", () => {
  const bad = {
    ...defaultGrammar,
    precedence: [{ operators: ["+", "-"] }, { operators: ["+", "*"] }],
  };
  assert.throws(
    () => createParserFromDefinition(bad),
    /duplicate operator.*"\+"/,
  );
});
