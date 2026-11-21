import { ASTNode } from "./ast";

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
  if (a.type !== b.type) return false;
  switch (a.type) {
    case "Literal":
      return (b as typeof a).value === a.value;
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
