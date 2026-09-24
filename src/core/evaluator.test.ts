import { test } from "node:test";
import assert from "node:assert/strict";

import { ASTNode } from "./ast";
import { evaluate } from "./evaluator";

const condition: ASTNode = {
  type: "BinaryExpression",
  operator: ">",
  left: { type: "Identifier", name: "order_total" },
  right: { type: "Literal", value: 5000 },
};

test("order_total > 5000 true при order_total=6000", () => {
  assert.equal(evaluate(condition, { order_total: 6000 }), true);
});

test("order_total > 5000 false при order_total=3000", () => {
  assert.equal(evaluate(condition, { order_total: 3000 }), false);
});

test("order_total > 5000 false при числе, равном порогу", () => {
  assert.equal(evaluate(condition, { order_total: 5000 }), false);
});

test("арифметика возвращает число (1 + 2 * 3 = 7)", () => {
  const arithmetic: ASTNode = {
    type: "BinaryExpression",
    operator: "+",
    left: { type: "Literal", value: 1 },
    right: {
      type: "BinaryExpression",
      operator: "*",
      left: { type: "Literal", value: 2 },
      right: { type: "Literal", value: 3 },
    },
  };
  assert.equal(evaluate(arithmetic, {}), 7);
});

test("бросает ошибку для неизвестной переменной", () => {
  assert.throws(() => evaluate(condition, {}), /Неизвестная переменная: order_total/);
});