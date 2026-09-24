import { test } from "node:test";
import assert from "node:assert/strict";

import { ASTNode } from "./ast";
import { evaluate } from "./evaluator";
import { parse } from "./parser";
import { optimize } from "./optimizer";

function countNodes(node: ASTNode): number {
  switch (node.type) {
    case "Literal":
    case "Identifier":
      return 1;
    case "BinaryExpression":
      return 1 + countNodes(node.left) + countNodes(node.right);
  }
}

test("folding: x > (2 * 5) сокращает 5 узлов до 3", () => {
  const tree = parse("x > (2 * 5)");
  assert.equal(countNodes(tree), 5);

  const optimized = optimize(tree);
  assert.equal(countNodes(optimized), 3);
});

test("folding: 2 * 5 заменяется на Literal 10", () => {
  const optimized = optimize(parse("x > (2 * 5)"));
  assert.deepEqual(optimized, {
    type: "BinaryExpression",
    operator: ">",
    left: { type: "Identifier", name: "x" },
    right: { type: "Literal", value: 10 },
  });
});

test("folding: 2 + 3 заменяется на Literal 5", () => {
  assert.deepEqual(optimize(parse("2 + 3")), { type: "Literal", value: 5 });
});

test("folding: не трогает выражения с переменными", () => {
  assert.deepEqual(optimize(parse("x + 1")), {
    type: "BinaryExpression",
    operator: "+",
    left: { type: "Identifier", name: "x" },
    right: { type: "Literal", value: 1 },
  });
});

test("folding: оптимизированное дерево сохраняет семантику", () => {
  const tree = parse("x > (2 * 5)");
  const optimized = optimize(tree);
  const context = { x: 11 };
  assert.equal(evaluate(tree, context), evaluate(optimized, context));
  assert.equal(evaluate(optimized, context), true);
});