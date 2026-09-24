import { test } from "node:test";
import assert from "node:assert/strict";

import { parse } from "./parser";
import { evaluate } from "./evaluator";

test("parse: order_total > 5000", () => {
  assert.deepEqual(parse("order_total > 5000"), {
    type: "BinaryExpression",
    operator: ">",
    left: { type: "Identifier", name: "order_total" },
    right: { type: "Literal", value: 5000 },
  });
});

test("parse: приоритет операндов 1 + 2 * 3", () => {
  assert.deepEqual(parse("1 + 2 * 3"), {
    type: "BinaryExpression",
    operator: "+",
    left: { type: "Literal", value: 1 },
    right: {
      type: "BinaryExpression",
      operator: "*",
      left: { type: "Literal", value: 2 },
      right: { type: "Literal", value: 3 },
    },
  });
});

test("parse: скобки меняют приоритет (1 + 2) * 3", () => {
  assert.deepEqual(parse("(1 + 2) * 3"), {
    type: "BinaryExpression",
    operator: "*",
    left: {
      type: "BinaryExpression",
      operator: "+",
      left: { type: "Literal", value: 1 },
      right: { type: "Literal", value: 2 },
    },
    right: { type: "Literal", value: 3 },
  });
});

test("parse: строковый литерал status == \"active\"", () => {
  assert.deepEqual(parse("status == \"active\""), {
    type: "BinaryExpression",
    operator: "==",
    left: { type: "Identifier", name: "status" },
    right: { type: "Literal", value: "active" },
  });
});

test("parse: логическое выражение с булевыми литералами", () => {
  assert.deepEqual(parse("vip && total >= 100"), {
    type: "BinaryExpression",
    operator: "&&",
    left: { type: "Identifier", name: "vip" },
    right: {
      type: "BinaryExpression",
      operator: ">=",
      left: { type: "Identifier", name: "total" },
      right: { type: "Literal", value: 100 },
    },
  });
});

test("parse: ошибка при незавершённом выражении", () => {
  assert.throws(() => parse("order_total >"), /Ожидался токен Завершение|Неожиданный токен/);
});

test("parse: ошибка на неизвестном символе", () => {
  assert.throws(() => parse("order_total @ 5000"), /Неизвестный символ "@"/);
});

test("eval: результат парсера корректно вычисляется", () => {
  assert.equal(evaluate(parse("order_total > 5000"), { order_total: 6000 }), true);
});