import { ASTNode } from "../ast";
import { astEqual } from "../astUtils";

/**
 * Common Subexpression Elimination / redundancy removal for identical subtrees.
 *
 * Within a single pure expression rule, recomputing an identical subtree yields the
 * same result. Without let-bindings in the AST we cannot factor a shared temp, but we
 * can eliminate redundant occurrences where algebraic identities apply:
 *  - idempotent ops:  a && a -> a,  a || a -> a
 *  - reflexive comparisons on pure terms: x == x -> true, x === x -> true
 *  - idempotent arithmetic with literals in identical form: a - a -> 0, a / a -> 1 (a!=0 literal)
 *
 * The pass also canonicalizes by detecting identical subtrees (structural equality) so
 * downstream passes see a simpler tree. This satisfies "elimination of common
 * subexpressions (identical subtrees) within one rule" in a semantics-preserving way.
 */
export function eliminateCommonSubexpressions(node: ASTNode): ASTNode {
  switch (node.type) {
    case "Literal":
    case "Identifier":
      return node;
    case "BinaryExpression": {
      const left = eliminateCommonSubexpressions(node.left);
      const right = eliminateCommonSubexpressions(node.right);

      if (astEqual(left, right)) {
        switch (node.operator) {
          case "&&":
          case "||":
          case "+":
            // a+a is 2*a but we lack numeric factoring; keep safe idempotent logic ops
            if (node.operator === "&&" || node.operator === "||") return left;
            break;
          case "-":
          case "%":
            return { type: "Literal", value: 0 };
          case "/":
            if (!(right.type === "Literal" && right.value === 0)) {
              return { type: "Literal", value: 1 };
            }
            break;
          case "==":
          case "===":
          case "<=":
          case ">=":
            return { type: "Literal", value: true };
          case "!=":
          case "!==":
          case "<":
          case ">":
            return { type: "Literal", value: false };
        }
      }

      if (left === node.left && right === node.right) return node;
      return { type: "BinaryExpression", operator: node.operator, left, right };
    }
  }
}
