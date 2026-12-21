import { ASTNode, BinaryExpression } from "../ast";
import { astEqual, checkAstLimits, rewriteAst } from "../astUtils";

/**
 * With short-circuiting and a stable JSON-like context, the first evaluation
 * already supplies the value (or error) of either identical logical operand.
 */
export function simplifyIdenticalOperands(node: BinaryExpression): ASTNode {
  if ((node.operator === "&&" || node.operator === "||") && astEqual(node.left, node.right)) {
    return node.left;
  }
  return node;
}

export function eliminateCommonSubexpressions(node: ASTNode): ASTNode {
  checkAstLimits(node);
  return rewriteAst(node, simplifyIdenticalOperands);
}
