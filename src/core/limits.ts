import { CompilationLimitError } from "./errors";

export const MAX_SOURCE_LENGTH = 65_536;
export const MAX_TOKENS = 4_095;
export const MAX_GROUPING_DEPTH = 64;
export const MAX_AST_DEPTH = 200;
export const MAX_AST_NODES = 4_095;

export function checkCompilationLimit(resource: string, value: number, max: number): void {
  if (value > max) throw new CompilationLimitError(resource, max);
}
