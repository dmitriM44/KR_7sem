import { test } from "node:test";
import assert from "node:assert/strict";

import { parse as oldParse } from "./parser";
import defaultGrammar from "./grammar/default-grammar.json";
import { createParserFromDefinition, parse as newParse, validateGrammarDefinition } from "./grammar";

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
  ];
  for (const expr of cases) {
    assert.deepEqual(newParse(expr), oldParse(expr), `AST differs for: ${expr}`);
  }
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
