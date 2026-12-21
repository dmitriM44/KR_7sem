import { ASTNode, BinaryExpression } from "./ast";
import { checkCompilationLimit, MAX_AST_DEPTH, MAX_AST_NODES } from "./limits";

export function checkAstLimits(node: ASTNode): number {
  const pending = [{ node, depth: 0 }];
  let nodes = 0;
  while (pending.length > 0) {
    const current = pending.pop()!;
    checkCompilationLimit("AST node count", ++nodes, MAX_AST_NODES);
    checkCompilationLimit("AST depth", current.depth, MAX_AST_DEPTH);
    if (current.node.type === "BinaryExpression") {
      const depth = current.depth + 1;
      pending.push({ node: current.node.right, depth }, { node: current.node.left, depth });
    }
  }
  return nodes;
}

/** Bottom-up rewrite of a tree already checked by checkAstLimits. */
export function rewriteAst(node: ASTNode, rewrite: (node: BinaryExpression) => ASTNode): ASTNode {
  if (node.type !== "BinaryExpression") return node;
  const left = rewriteAst(node.left, rewrite);
  const right = rewriteAst(node.right, rewrite);
  return rewrite(left === node.left && right === node.right ? node : { ...node, left, right });
}

export function countNodes(node: ASTNode): number {
  switch (node.type) {
    case "Literal":
    case "Identifier":
      return 1;
    case "BinaryExpression":
      return 1 + countNodes(node.left) + countNodes(node.right);
  }
}

export function astEqual(a: ASTNode, b: ASTNode): boolean {
  if (a === b) return true;
  if (a.type !== b.type) return false;
  switch (a.type) {
    case "Literal":
      return Object.is((b as typeof a).value, a.value);
    case "Identifier":
      return (b as typeof a).name === a.name;
    case "BinaryExpression": {
      const bb = b as typeof a;
      return bb.operator === a.operator && astEqual(a.left, bb.left) && astEqual(a.right, bb.right);
    }
  }
}

export function collectVariables(node: ASTNode): string[] {
  const vars = new Set<string>();
  walk(node, vars);
  return Array.from(vars).sort();
}

function walk(node: ASTNode, vars: Set<string>): void {
  switch (node.type) {
    case "Literal":
      return;
    case "Identifier":
      vars.add(node.name);
      return;
    case "BinaryExpression":
      walk(node.left, vars);
      walk(node.right, vars);
      return;
  }
}
