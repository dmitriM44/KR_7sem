import { ASTNode, BinaryExpression, BinaryOperator } from "../ast";
import { astEqual } from "../astUtils";

type CmpOp = ">" | "<" | ">=" | "<=";

interface SimpleCmp {
  name: string;
  op: CmpOp;
  value: number;
}

function asSimpleCmp(node: ASTNode): SimpleCmp | null {
  if (node.type !== "BinaryExpression") return null;
  const { operator, left, right } = node;
  if (left.type === "Identifier" && right.type === "Literal" && typeof right.value === "number") {
    if (operator === ">" || operator === "<" || operator === ">=" || operator === "<=") {
      return { name: left.name, op: operator, value: right.value };
    }
  }
  return null;
}

/** Returns true if cmp A being true implies cmp B is true (same variable). */
function implies(a: SimpleCmp, b: SimpleCmp): boolean {
  if (a.name !== b.name) return false;
  switch (a.op) {
    case ">":
      if (b.op === ">" || b.op === ">=") return a.value >= b.value;
      return false;
    case ">=":
      if (b.op === ">") return a.value > b.value;
      if (b.op === ">=") return a.value >= b.value;
      return false;
    case "<":
      if (b.op === "<" || b.op === "<=") return a.value <= b.value;
      return false;
    case "<=":
      if (b.op === "<") return a.value < b.value;
      if (b.op === "<=") return a.value <= b.value;
      return false;
  }
}

function flatten(node: ASTNode, op: "&&" | "||"): ASTNode[] {
  if (node.type === "BinaryExpression" && node.operator === op) {
    return [...flatten(node.left, op), ...flatten(node.right, op)];
  }
  return [node];
}

function buildChain(parts: ASTNode[], op: "&&" | "||"): ASTNode {
  return parts.reduce((acc, cur) => ({
    type: "BinaryExpression",
    operator: op as BinaryOperator,
    left: acc,
    right: cur,
  }) as BinaryExpression);
}

function simplifyLogicalChain(node: BinaryExpression): ASTNode {
  const op = node.operator as "&&" | "||";
  let parts = flatten(node, op).map(logicalSimplify);

  if (op === "&&") {
    const cmps = parts.map(asSimpleCmp);
    const keep = parts.map(() => true);
    for (let i = 0; i < parts.length; i++) {
      for (let j = 0; j < parts.length; j++) {
        if (i === j || !keep[i] || !keep[j]) continue;
        const a = cmps[i];
        const b = cmps[j];
        if (a && b && implies(a, b)) keep[j] = false; // a stronger => b redundant
      }
    }
    parts = parts.filter((_, i) => keep[i]);
  } else {
    const cmps = parts.map(asSimpleCmp);
    const keep = parts.map(() => true);
    for (let i = 0; i < parts.length; i++) {
      for (let j = 0; j < parts.length; j++) {
        if (i === j || !keep[i] || !keep[j]) continue;
        const a = cmps[i];
        const b = cmps[j];
        if (a && b && implies(a, b)) keep[i] = false; // a => b, so a||b == b
      }
    }
    parts = parts.filter((_, i) => keep[i]);
  }

  // Idempotence on identical subtrees: a && a -> a, a || a -> a
  const unique: ASTNode[] = [];
  for (const p of parts) {
    if (!unique.some((u) => astEqual(u, p))) unique.push(p);
  }
  parts = unique;

  if (parts.length === 1) return parts[0];
  return buildChain(parts, op);
}

export function logicalSimplify(node: ASTNode): ASTNode {
  switch (node.type) {
    case "Literal":
    case "Identifier":
      return node;
    case "BinaryExpression": {
      const left = logicalSimplify(node.left);
      const right = logicalSimplify(node.right);
      const n: BinaryExpression = { ...node, left, right };

      // Constant short-circuit (JS semantics).
      if (n.operator === "&&") {
        if (left.type === "Literal") return left.value ? right : left;
        if (right.type === "Literal" && right.value === true) return left;
      }
      if (n.operator === "||") {
        if (left.type === "Literal") return left.value ? left : right;
        if (right.type === "Literal" && right.value === false) return left;
      }

      if (n.operator === "&&" || n.operator === "||") {
        return simplifyLogicalChain(n);
      }

      if (left === node.left && right === node.right) return node;
      return n;
    }
  }
}
