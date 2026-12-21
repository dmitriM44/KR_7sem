import { ASTNode, BinaryExpression } from "./ast";
import { checkAstLimits, countNodes, rewriteAst } from "./astUtils";
import { applyBinaryOperator } from "./evaluator";
import { MAX_SOURCE_LENGTH } from "./limits";
import { simplifyIdenticalOperands } from "./passes/cse";
import { simplifyLogicalExpression } from "./passes/logicalSimplify";

function constantFold(node: BinaryExpression): ASTNode {
  const { operator, left, right } = node;
  if (left.type !== "Literal" || right.type !== "Literal") return node;
  // Large string results stay at runtime, including for trees built outside the parser.
  if (operator === "+" && (typeof left.value === "string" || typeof right.value === "string") &&
      String(left.value).length + String(right.value).length > MAX_SOURCE_LENGTH) {
    return node;
  }
  return { type: "Literal", value: applyBinaryOperator(operator, left.value, right.value) };
}

export interface OptimizationStats {
  originalAst: ASTNode;
  ast: ASTNode;
  nodesBefore: number;
  nodesAfter: number;
  /** Number of rewrite sites per pass, including sites in branches later removed. */
  rewrites: {
    constantFolding: number;
    logicalSimplification: number;
    identicalSubtrees: number;
  };
}

/**
 * Rewrite children first so every parent sees their final form. Each rule returns
 * either a literal or an already normalized child, reaching a fixed point in one walk.
 */
export function optimizeWithStats(node: ASTNode): OptimizationStats {
  const nodesBefore = checkAstLimits(node);
  const rewrites = { constantFolding: 0, logicalSimplification: 0, identicalSubtrees: 0 };
  const ast = rewriteAst(node, (binary) => {
    const folded = constantFold(binary);
    if (folded !== binary) {
      rewrites.constantFolding++;
      return folded;
    }
    const simplified = simplifyLogicalExpression(binary);
    if (simplified !== binary) {
      rewrites.logicalSimplification++;
      return simplified;
    }
    const deduplicated = simplifyIdenticalOperands(binary);
    if (deduplicated !== binary) rewrites.identicalSubtrees++;
    return deduplicated;
  });
  return { originalAst: node, ast, nodesBefore, nodesAfter: countNodes(ast), rewrites };
}

export function optimize(node: ASTNode): ASTNode {
  return optimizeWithStats(node).ast;
}
