/**
 * Declarative grammar definition for the DSL.
 * Format is JSON-serializable so it can be stored in DB (grammar_versions)
 * and hot-swapped at runtime without code changes.
 */

export interface PrecedenceLevel {
  /** Binary operators at this precedence level (left-associative). */
  operators: string[];
}

export interface GrammarDefinition {
  name: string;
  literals: {
    number: boolean;
    string: boolean;
    /** Identifier tokens treated as literal values (e.g. true/false/null). */
    booleanKeywords: string[];
  };
  identifier: {
    /** Regex source for valid identifier names. */
    pattern: string;
  };
  grouping: {
    left: string;
    right: string;
  };
  /**
   * Binary operator precedence levels, ordered from LOWEST to HIGHEST
   * binding power (e.g. [ ["||"], ["&&"], ..., ["*","/","%"] ]).
   * The table-driven parser consumes levels in this order.
   */
  precedence: PrecedenceLevel[];
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateGrammarDefinition(def: unknown): ValidationResult {
  const errors: string[] = [];

  if (!isObject(def)) {
    return { ok: false, errors: ["Grammar definition must be an object"] };
  }

  if (typeof def.name !== "string" || def.name.trim().length === 0) {
    errors.push("name must be a non-empty string");
  }

  if (!isObject(def.literals)) {
    errors.push("literals must be an object");
  } else {
    if (typeof def.literals.number !== "boolean") {
      errors.push("literals.number must be a boolean");
    }
    if (typeof def.literals.string !== "boolean") {
      errors.push("literals.string must be a boolean");
    }
    if (!Array.isArray(def.literals.booleanKeywords) ||
        !def.literals.booleanKeywords.every((k) => typeof k === "string")) {
      errors.push("literals.booleanKeywords must be an array of strings");
    }
  }

  if (!isObject(def.identifier) || typeof def.identifier.pattern !== "string") {
    errors.push("identifier.pattern must be a string");
  } else {
    try {
      // eslint-disable-next-line no-new
      new RegExp(`^${def.identifier.pattern}$`);
    } catch {
      errors.push(`identifier.pattern is not a valid regex: ${def.identifier.pattern}`);
    }
  }

  if (!isObject(def.grouping) ||
      typeof def.grouping.left !== "string" ||
      typeof def.grouping.right !== "string") {
    errors.push("grouping.left and grouping.right must be strings");
  } else if (def.grouping.left.length === 0 || def.grouping.right.length === 0) {
    errors.push("grouping.left and grouping.right must be non-empty");
  }

  if (!Array.isArray(def.precedence) || def.precedence.length === 0) {
    errors.push("precedence must be a non-empty array of levels");
  } else {
    const seen = new Set<string>();
    for (let i = 0; i < def.precedence.length; i++) {
      const level = def.precedence[i];
      if (!isObject(level) || !Array.isArray(level.operators) || level.operators.length === 0) {
        errors.push(`precedence[${i}].operators must be a non-empty array of strings`);
        continue;
      }
      for (const op of level.operators) {
        if (typeof op !== "string" || op.length === 0) {
          errors.push(`precedence[${i}] contains an invalid operator`);
          continue;
        }
        if (seen.has(op)) {
          errors.push(`duplicate operator in precedence table: "${op}"`);
        }
        seen.add(op);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

export function assertValidGrammar(def: unknown): GrammarDefinition {
  const result = validateGrammarDefinition(def);
  if (!result.ok) {
    throw new Error(`Invalid grammar definition: ${result.errors.join("; ")}`);
  }
  return def as GrammarDefinition;
}
