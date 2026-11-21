import { ASTNode, BinaryExpression } from "./ast";
import { MissingVariableError } from "./errors";

export interface EvaluateOptions {
  maxSteps?: number;
  maxDepth?: number;
}

const DEFAULT_MAX_STEPS = 10_000;
const DEFAULT_MAX_DEPTH = 200;

export function evaluate(node: ASTNode, context: Record<string, any>, options: EvaluateOptions = {}): any {
  const state = {
    steps: 0,
    maxSteps: options.maxSteps ?? DEFAULT_MAX_STEPS,
    maxDepth: options.maxDepth ?? DEFAULT_MAX_DEPTH,
  };
  return evalNode(node, context, state, 0);
}

function evalNode(
  node: ASTNode,
  context: Record<string, any>,
  state: { steps: number; maxSteps: number; maxDepth: number },
  depth: number,
): any {
  state.steps++;
  if (state.steps > state.maxSteps) {
    throw new Error(`Execution step limit exceeded (${state.maxSteps})`);
  }
  if (depth > state.maxDepth) {
    throw new Error(`Execution depth limit exceeded (${state.maxDepth})`);
  }

  switch (node.type) {
    case "Literal":
      return node.value;
    case "Identifier":
      return resolveIdentifier(node.name, context);
    case "BinaryExpression":
      return evalBinary(node, context, state, depth);
    default:
      throw new Error(`Unknown AST node type: ${(node as ASTNode).type}`);
  }
}

function resolveIdentifier(name: string, context: Record<string, any>): any {
  if (!(name in context)) {
    throw new MissingVariableError(name, [], Object.keys(context).sort());
  }
  return context[name];
}

function evalBinary(
  node: BinaryExpression,
  context: Record<string, any>,
  state: { steps: number; maxSteps: number; maxDepth: number },
  depth: number,
): any {
  const left = evalNode(node.left, context, state, depth + 1);
  const right = evalNode(node.right, context, state, depth + 1);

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
      return left && right;
    case "||":
      return left || right;
  }
}
