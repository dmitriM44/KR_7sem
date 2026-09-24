import { ASTNode, BinaryExpression } from "./ast";

export function evaluate(node: ASTNode, context: Record<string, any>): any {
  switch (node.type) {
    case "Literal":
      return node.value;
    case "Identifier":
      return resolveIdentifier(node.name, context);
    case "BinaryExpression":
      return evaluateBinary(node, context);
    default:
      throw new Error(`Неизвестный тип узла AST: ${(node as ASTNode).type}`);
  }
}

function resolveIdentifier(name: string, context: Record<string, any>): any {
  if (!(name in context)) {
    throw new Error(`Неизвестная переменная: ${name}`);
  }
  return context[name];
}

function evaluateBinary(node: BinaryExpression, context: Record<string, any>): any {
  const left = evaluate(node.left, context);
  const right = evaluate(node.right, context);

  switch (node.operator) {
    case "+":
      return left + right;
    case "-":
      return left - right;
    case "*":
      return left * right;
    case "/":
      return left / right;
    case "%":
      return left % right;
    case ">":
      return left > right;
    case "<":
      return left < right;
    case ">=":
      return left >= right;
    case "<=":
      return left <= right;
    case "==":
      return left == right;
    case "!=":
      return left != right;
    case "===":
      return left === right;
    case "!==":
      return left !== right;
    case "&&":
      return Boolean(left) && Boolean(right);
    case "||":
      return Boolean(left) || Boolean(right);
  }
}