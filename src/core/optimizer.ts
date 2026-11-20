import { ASTNode, BinaryOperator, LiteralExpression } from "./ast";
import { countNodes } from "./astUtils";
import { eliminateCommonSubexpressions } from "./passes/cse";
import { logicalSimplify } from "./passes/logicalSimplify";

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
  "&&": (left, right) => left && right,
  "||": (left, right) => left || right,
};

function constantFold(node: ASTNode): ASTNode {
  switch (node.type) {
    case "Literal":
    case "Identifier":
      return node;
    case "BinaryExpression": {
      const left = constantFold(node.left);
      const right = constantFold(node.right);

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

export interface OptimizationStats {
  ast: ASTNode;
  nodesBefore: number;
  nodesAfter: number;
}

/**
 * Optimization pipeline: constant folding -> logical simplification -> CSE,
 * iterated to a fixed point (passes can enable each other).
 */
export function optimizeWithStats(node: ASTNode): OptimizationStats {
  const nodesBefore = countNodes(node);
  let current = node;
  for (let i = 0; i < 10; i++) {
    const next = eliminateCommonSubexpressions(logicalSimplify(constantFold(current)));
    if (next === current) {
      current = next;
      break;
    }
    current = next;
  }
  return { ast: current, nodesBefore, nodesAfter: countNodes(current) };
}

export function optimize(node: ASTNode): ASTNode {
  return optimizeWithStats(node).ast;
}
