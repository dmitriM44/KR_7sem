import { test } from "node:test";
import assert from "node:assert/strict";

import { parse } from "./grammar";
import { evaluate } from "./evaluator";
import { logicalSimplify } from "./passes/logicalSimplify";
import { eliminateCommonSubexpressions } from "./passes/cse";
import { countNodes } from "./astUtils";

test("logical: x > 5 && x > 3 simplifies to x > 5", () => {
  const ast = logicalSimplify(parse("x > 5 && x > 3"));
  assert.deepEqual(ast, parse("x > 5"));
});

test("logical: x > 3 && x > 5 simplifies to x > 5 (order independent)", () => {
  const ast = logicalSimplify(parse("x > 3 && x > 5"));
  assert.deepEqual(ast, parse("x > 5"));
});

test("logical: true && y simplifies to y (semantics preserved)", () => {
  const original = parse("flag && y");
  const simplified = logicalSimplify(parse("true && y"));
  assert.deepEqual(simplified, parse("y"));
  // semantics with boolean-like y
  assert.equal(evaluate(simplified, { y: 42 }), evaluate(original, { flag: true, y: 42 }));
});

test("logical: false && y short-circuits to false", () => {
  const simplified = logicalSimplify(parse("false && y"));
  assert.deepEqual(simplified, { type: "Literal", value: false });
});

test("logical: false || y simplifies to y, true || y to true", () => {
  assert.deepEqual(logicalSimplify(parse("false || y")), parse("y"));
  assert.deepEqual(logicalSimplify(parse("true || y")), { type: "Literal", value: true });
});

test("logical: semantics preserved on redundant comparison", () => {
  const original = parse("x > 5 && x > 3");
  const simplified = logicalSimplify(original);
  for (const x of [2, 4, 6]) {
    assert.equal(evaluate(simplified, { x }), evaluate(original, { x }), `x=${x}`);
  }
});

test("cse: a && a simplifies to a (identical subtree)", () => {
  const ast = eliminateCommonSubexpressions(parse("a && a"));
  assert.deepEqual(ast, parse("a"));
});

test("cse: x == x simplifies to true, x != x to false", () => {
  assert.deepEqual(eliminateCommonSubexpressions(parse("x == x")), { type: "Literal", value: true });
  assert.deepEqual(eliminateCommonSubexpressions(parse("x != x")), { type: "Literal", value: false });
});

test("cse: (x + 1) - (x + 1) simplifies to 0 (identical subtrees)", () => {
  const original = parse("(x + 1) - (x + 1)");
  const simplified = eliminateCommonSubexpressions(original);
  assert.deepEqual(simplified, { type: "Literal", value: 0 });
  assert.ok(countNodes(simplified) < countNodes(original));
});

test("cse: semantics preserved on identical-subtree elimination", () => {
  const original = parse("(x + 1) == (x + 1)");
  const simplified = eliminateCommonSubexpressions(original);
  for (const x of [0, 5, -2]) {
    assert.equal(evaluate(simplified, { x }), evaluate(original, { x }));
  }
});
