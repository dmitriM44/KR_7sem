export class MissingVariableError extends Error {
  readonly code = "MISSING_VARIABLE" as const;
  readonly variable: string;
  readonly required: string[];
  readonly provided: string[];

  constructor(variable: string, required: string[], provided: string[]) {
    super(`Неизвестная переменная: ${variable}`);
    this.name = "MissingVariableError";
    this.variable = variable;
    this.required = required;
    this.provided = provided;
  }
}

export function isMissingVariableError(error: unknown): error is MissingVariableError {
  return error instanceof MissingVariableError;
}
