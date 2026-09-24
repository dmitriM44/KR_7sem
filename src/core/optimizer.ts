import { ASTNode, BinaryOperator, LiteralExpression } from "./ast";

const BINARY_EVAL: Record<BinaryOperator, (left: any, right: any) => any> = {
  "+": (left, right) => left + right,
  "-": (left, right) => left - right,
  "*": (left, right) => left * right,
  "/": (left, right) => left / right,
  "%": (left, right) => left % right,
  ">": (left, right) => left > right,
  "<": (left, right) => left < right,
  ">=": (left, right) => left >= right,
  "<=": (left, right) => left <= right,
  "==": (left, right) => left == right,
  "!=": (left, right) => left != right,
  "===": (left, right) => left === right,
  "!==": (left, right) => left !== right,
  "&&": (left, right) => Boolean(left) && Boolean(right),
  "||": (left, right) => Boolean(left) || Boolean(right),
};

export function optimize(node: ASTNode): ASTNode {
  switch (node.type) {
    case "Literal":
    case "Identifier":
      return node;
    case "BinaryExpression": {
      const left = optimize(node.left);
      const right = optimize(node.right);

      const folded = tryFold(node.operator, left, right);
      if (folded) {
        return folded;
      }

      if (left === node.left && right === node.right) {
        return node;
      }

      return { type: "BinaryExpression", operator: node.operator, left, right };
    }
  }
}

function tryFold(
  operator: BinaryOperator,
  left: ASTNode,
  right: ASTNode,
): LiteralExpression | null {
  if (left.type !== "Literal" || right.type !== "Literal") {
    return null;
  }

  if ((operator === "/" || operator === "%") && right.value === 0) {
    return null;
  }

  return { type: "Literal", value: BINARY_EVAL[operator](left.value, right.value) };
}