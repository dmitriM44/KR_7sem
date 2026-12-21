import { test } from "node:test";
import assert from "node:assert/strict";

import { ASTNode, BINARY_OPERATORS } from "./ast";
import { evaluate } from "./evaluator";
import { CompilationLimitError } from "./errors";
import { createParserFromDefinition, parse as tableParse } from "./grammar";
import defaultGrammar from "./grammar/default-grammar.json";
import { MAX_AST_DEPTH, MAX_GROUPING_DEPTH, MAX_SOURCE_LENGTH } from "./limits";
import { optimizeWithStats } from "./optimizer";
import { parse as referenceParse } from "./parser";

test("both parsers enforce compilation limits at boundaries", () => {
  function group(code: string, depth: number): string {
    return "(".repeat(depth) + code + ")".repeat(depth);
  }
  let balanced = "1";
  for (let i = 0; i < 10; i++) balanced = `(${balanced}+${balanced})`;
  const maxLevelsParser = createParserFromDefinition({
    ...defaultGrammar,
    precedence: BINARY_OPERATORS.map((operator) => ({ operators: [operator] })),
  });
  for (const parse of [tableParse, referenceParse, maxLevelsParser]) {
    const check = (code: string, resource: string) => assert.throws(() => parse(code),
      (error) => error instanceof CompilationLimitError && error.message.includes(resource));
    assert.equal(evaluate(parse(" ".repeat(MAX_SOURCE_LENGTH - 1) + "1"), {}), 1);
    check(" ".repeat(MAX_SOURCE_LENGTH) + "1", "source length");
    assert.equal(evaluate(parse(group("1", MAX_GROUPING_DEPTH)), {}), 1);
    check(group("1", MAX_GROUPING_DEPTH + 1), "grouping depth");
    assert.equal(evaluate(parse(group(balanced, 1)), {}), 1024); // 4,095 tokens, excluding EOF.
    check(group(balanced, 2), "token count");
    assert.equal(evaluate(parse("1+".repeat(MAX_AST_DEPTH) + "1"), {}), MAX_AST_DEPTH + 1);
    check("1+".repeat(MAX_AST_DEPTH + 1) + "1", "AST depth");
  }
});

test("optimizer rejects over-budget ASTs and cycles before recursive passes", () => {
  const leaf: ASTNode = { type: "Literal", value: 1 };
  let tree: ASTNode = leaf;
  for (let i = 0; i < 11; i++) tree = { type: "BinaryExpression", operator: "+", left: tree, right: tree };
  assert.equal(optimizeWithStats(tree).nodesBefore, 4095);
  assert.throws(() => optimizeWithStats({ type: "BinaryExpression", operator: "+", left: tree, right: leaf }),
    /Compilation AST node count limit exceeded/);
  const cyclic: ASTNode = { type: "BinaryExpression", operator: "+", left: leaf, right: leaf };
  cyclic.left = cyclic;
  assert.throws(() => optimizeWithStats(cyclic), /Compilation AST depth limit exceeded/);
});

test("optimizer leaves oversized string concatenation to the evaluator", () => {
  const value = "a".repeat(MAX_SOURCE_LENGTH);
  const ast: ASTNode = {
    type: "BinaryExpression",
    operator: "+",
    left: { type: "Literal", value },
    right: { type: "Literal", value: "b" },
  };
  const { ast: optimized, rewrites } = optimizeWithStats(ast);
  assert.equal(optimized, ast);
  assert.equal(rewrites.constantFolding, 0);
  assert.equal(evaluate(optimized, {}), value + "b");
});

test("evaluate charges execution budgets only for visited nodes", () => {
  const context = {};
  const skipped = tableParse("false && missing");
  assert.equal(evaluate(skipped, context, { maxSteps: 2 }), false);
  assert.throws(() => evaluate(skipped, context, { maxSteps: 1 }), /Execution step limit exceeded/);
  assert.throws(() => evaluate(skipped, context, { maxDepth: 0 }), /Execution depth limit exceeded/);
  assert.throws(() => evaluate(skipped, context, { maxDepth: Infinity }), RangeError);
  assert.throws(() => evaluate(skipped, context, { maxSteps: NaN }), RangeError);
});
