import { ASTNode } from "../ast";
import defaultGrammarJson from "./default-grammar.json";
import { GrammarDefinition, assertValidGrammar } from "./definition";
import { createTableDrivenParser } from "./tableParser";

export type ParseFn = (input: string) => ASTNode;

let currentGrammar: GrammarDefinition = assertValidGrammar(defaultGrammarJson);
let currentParse: ParseFn = createTableDrivenParser(currentGrammar);
let currentGrammarVersion = 1;

export function getCurrentGrammar(): GrammarDefinition {
  return currentGrammar;
}

export function getCurrentGrammarVersion(): number {
  return currentGrammarVersion;
}

export function getCurrentParser(): ParseFn {
  return currentParse;
}

/** Parses using the currently active grammar (hot-swappable). */
export function parse(input: string): ASTNode {
  return currentParse(input);
}

/** Validates and activates a new grammar definition; returns the activated grammar. */
export function setCurrentGrammar(def: unknown, version = currentGrammarVersion): GrammarDefinition {
  const grammar = assertValidGrammar(def);
  const parser = createTableDrivenParser(grammar);
  publishGrammar(grammar, parser, version);
  return grammar;
}

export function publishGrammar(grammar: GrammarDefinition, parser: ParseFn, version: number): void {
  // Swap atomically at module level after successful creation.
  currentGrammar = grammar;
  currentParse = parser;
  currentGrammarVersion = version;
}

/** Creates a parser from a definition without activating it (for validation/compat checks). */
export function createParserFromDefinition(def: unknown): ParseFn {
  const grammar = assertValidGrammar(def);
  return createTableDrivenParser(grammar);
}

export { GrammarDefinition, validateGrammarDefinition, assertValidGrammar } from "./definition";
export { createTableDrivenParser } from "./tableParser";
