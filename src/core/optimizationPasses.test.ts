import { test } from "node:test";
import assert from "node:assert/strict";

import { parse } from "./grammar";
import { evaluate } from "./evaluator";
import { logicalSimplify } from "./passes/logicalSimplify";
import { eliminateCommonSubexpressions } from "./passes/cse";
import { astEqual } from "./astUtils";
import { optimizeWithStats } from "./optimizer";

test("logical: comparison chains keep their evaluation order", () => {
  for (const code of [
    "x > 5 && x > 3",
    "x > 3 && missing && x > 5",
    "x > 5 || missing || x > 3",
  ]) {
    const original = parse(code);
    assert.equal(logicalSimplify(original), original);
    assert.equal(optimizeWithStats(original).ast, original);
  }
});

test("logical: a known left operand selects the result without changing its type", () => {
  for (const [code, expected] of [
    ["true && y", "y"],
    ["0 && y", "0"],
    ["'' || y", "y"],
    ["'vip' || y", "'vip'"],
  ]) {
    assert.deepEqual(logicalSimplify(parse(code)), parse(expected));
  }
});

test("logical: a literal on the right is not an identity for arbitrary values", () => {
  for (const code of ["x && true", "x || false", "x && false", "x || true"]) {
    const original = parse(code);
    assert.equal(logicalSimplify(original), original);
  }
});

test("identical logical operands reuse the first operand and preserve its errors", () => {
  for (const code of ["a && a", "a || a"]) {
    const optimized = eliminateCommonSubexpressions(parse(code));
    assert.deepEqual(optimized, parse("a"));
    assert.equal(evaluate(optimized, { a: "vip" }), "vip");
    assert.throws(() => evaluate(optimized, {}), /Неизвестная переменная: a/);
  }
});

test("identical arithmetic and comparison operands keep both reads and the operation", () => {
  for (const code of ["x == x", "x != x", "x <= x", "x / x", "x % x", "(x+1)-(x+1)"]) {
    const original = parse(code);
    assert.equal(eliminateCommonSubexpressions(original), original);
    assert.equal(optimizeWithStats(original).ast, original);
  }
});

test("AST equality distinguishes signed zero and recognizes identical NaN literals", () => {
  assert.equal(astEqual({ type: "Literal", value: 0 }, { type: "Literal", value: -0 }), false);
  assert.equal(astEqual({ type: "Literal", value: NaN }, { type: "Literal", value: NaN }), true);
});

test("optimizer exposes both trees and statistics and reaches a fixed point", () => {
  const original = parse("(true && (x > (2 * 5))) || x > 10");
  const unchanged = structuredClone(original);
  const stats = optimizeWithStats(original);
  assert.equal(stats.originalAst, original);
  assert.deepEqual(original, unchanged);
  assert.deepEqual(stats.ast, parse("x > 10"));
  assert.equal(stats.nodesBefore, 11);
  assert.equal(stats.nodesAfter, 3);
  assert.deepEqual(stats.rewrites, { constantFolding: 1, logicalSimplification: 1, identicalSubtrees: 1 });
  const repeated = optimizeWithStats(stats.ast);
  assert.equal(repeated.ast, stats.ast);
  assert.deepEqual(repeated.rewrites, { constantFolding: 0, logicalSimplification: 0, identicalSubtrees: 0 });
});
