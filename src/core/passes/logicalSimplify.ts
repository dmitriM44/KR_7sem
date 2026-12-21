import { ASTNode, BinaryExpression } from "../ast";
import { checkAstLimits, rewriteAst } from "../astUtils";

export function simplifyLogicalExpression(node: BinaryExpression): ASTNode {
  const { operator, left, right } = node;
  if (left.type === "Literal") {
    if (operator === "&&") return left.value ? right : left;
    if (operator === "||") return left.value ? left : right;
  }
  return node;
}

export function logicalSimplify(node: ASTNode): ASTNode {
  checkAstLimits(node);
  return rewriteAst(node, simplifyLogicalExpression);
}
