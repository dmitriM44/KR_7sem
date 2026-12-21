import { ASTNode, BinaryExpression, BinaryOperator } from "./ast";
import { MissingVariableError } from "./errors";
import { MAX_AST_DEPTH } from "./limits";

export interface EvaluateOptions {
  maxSteps?: number;
  maxDepth?: number;
}

const DEFAULT_MAX_STEPS = 10_000;

export function evaluate(node: ASTNode, context: Record<string, any>, options: EvaluateOptions = {}): any {
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  const maxDepth = options.maxDepth ?? MAX_AST_DEPTH;
  if (!Number.isSafeInteger(maxSteps) || maxSteps < 0) {
    throw new RangeError("maxSteps must be a non-negative safe integer");
  }
  if (!Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > MAX_AST_DEPTH) {
    throw new RangeError(`maxDepth must be an integer between 0 and ${MAX_AST_DEPTH}`);
  }
  const state = { steps: 0, maxSteps, maxDepth };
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
  if (!Object.hasOwn(context, name)) {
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
  if ((node.operator === "&&" && !left) || (node.operator === "||" && left)) {
    return left;
  }
  const right = evalNode(node.right, context, state, depth + 1);
  return applyBinaryOperator(node.operator, left, right);
}

/** Applies an operator to already evaluated values. Traversal handles short-circuiting. */
export function applyBinaryOperator(operator: BinaryOperator, left: any, right: any): any {
  switch (operator) {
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
