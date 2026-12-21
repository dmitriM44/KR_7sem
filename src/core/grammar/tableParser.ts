import { ASTNode, BinaryOperator } from "../ast";
import { checkAstLimits } from "../astUtils";
import { checkCompilationLimit, MAX_GROUPING_DEPTH, MAX_SOURCE_LENGTH, MAX_TOKENS } from "../limits";
import { assertValidGrammar, GrammarDefinition } from "./definition";

export enum GTokenType {
  Number = "Number",
  String = "String",
  Identifier = "Identifier",
  Operator = "Operator",
  LeftParen = "LeftParen",
  RightParen = "RightParen",
  End = "End",
}

export interface GToken {
  type: GTokenType;
  value: string;
  position: number;
}

/**
 * Table-driven parser built from a declarative GrammarDefinition.
 *
 * Design choice: instead of generating source code or depending on a parser-generator
 * library, we interpret the grammar description at runtime. A small tokenizer derives its
 * operator set from the precedence table, and a single recursive function walks precedence
 * levels from lowest to highest binding power. This keeps the implementation dependency-free,
 * makes hot-replacement trivial (swap the definition, get a new parse function), and is
 * sufficient for the expression grammar used by this DSL.
 */
export function createTableDrivenParser(grammar: GrammarDefinition): (input: string) => ASTNode {
  assertValidGrammar(grammar);
  const levels = grammar.precedence.map((level) => new Set(level.operators));
  const operatorsByLength = grammar.precedence.flatMap((level) => level.operators)
    .sort((a, b) => b.length - a.length);
  const identifierPattern = new RegExp(`^(?:${grammar.identifier.pattern})$`);
  const { left: leftBracket, right: rightBracket } = grammar.grouping;
  const { number: allowNumber, string: allowString, booleanKeywords } = grammar.literals;
  const keywordSet = new Set(booleanKeywords);

  function tokenize(input: string): GToken[] {
    checkCompilationLimit("source length", input.length, MAX_SOURCE_LENGTH);
    const numberRe = /\d+(\.\d+)?/y;
    const identifierRe = /[a-zA-Z_][a-zA-Z0-9_]*/y;
    const tokens: GToken[] = [];
    let index = 0;

    while (index < input.length) {
      const char = input[index];

      if (/\s/.test(char)) {
        index++;
        continue;
      }

      checkCompilationLimit("token count", tokens.length + 1, MAX_TOKENS);

      if (char === leftBracket) {
        tokens.push({ type: GTokenType.LeftParen, value: char, position: index });
        index++;
        continue;
      }

      if (char === rightBracket) {
        tokens.push({ type: GTokenType.RightParen, value: char, position: index });
        index++;
        continue;
      }

      if (allowString && (char === "'" || char === '"')) {
        const token = readStringLiteral(input, index);
        tokens.push(token);
        index = token.position + token.value.length + 2;
        continue;
      }

      if (allowNumber) {
        numberRe.lastIndex = index;
        const numberMatch = numberRe.exec(input);
        if (numberMatch) {
          tokens.push({ type: GTokenType.Number, value: numberMatch[0], position: index });
          index += numberMatch[0].length;
          continue;
        }
      }

      identifierRe.lastIndex = index;
      const identifierMatch = identifierRe.exec(input);
      if (identifierMatch) {
        const value = identifierMatch[0];
        if (!identifierPattern.test(value)) {
          throw new Error(`Invalid identifier "${value}" at position ${index}`);
        }
        tokens.push({ type: GTokenType.Identifier, value, position: index });
        index += value.length;
        continue;
      }

      const operator = operatorsByLength.find((op) => input.startsWith(op, index));
      if (operator) {
        tokens.push({ type: GTokenType.Operator, value: operator, position: index });
        index += operator.length;
        continue;
      }

      throw new Error(`Unknown character "${char}" at position ${index}`);
    }

    tokens.push({ type: GTokenType.End, value: "", position: input.length });
    return tokens;
  }

  function readStringLiteral(input: string, start: number): GToken {
    const quote = input[start];
    let index = start + 1;
    while (index < input.length && input[index] !== quote) {
      index++;
    }
    if (index >= input.length) {
      throw new Error(`Unterminated string starting at position ${start}`);
    }
    return { type: GTokenType.String, value: input.slice(start + 1, index), position: start };
  }

  function parse(input: string): ASTNode {
    const tokens = tokenize(input);
    let pos = 0;
    let groupingDepth = 0;

    const peek = (): GToken => tokens[pos];

    const expect = (type: GTokenType): GToken => {
      const token = peek();
      if (token.type !== type) {
        throw new Error(`Expected token ${type}, got "${token.value}" (position ${token.position})`);
      }
      pos++;
      return token;
    };

    const error = (message: string): Error => {
      const token = peek();
      return new Error(`${message} (position ${token.position})`);
    };

    const parseLevel = (level: number): ASTNode => {
      if (level >= levels.length) {
        return parsePrimary();
      }
      const ops = levels[level];
      let left = parseLevel(level + 1);
      while (peek().type === GTokenType.Operator && ops.has(peek().value)) {
        const operator = peek().value as BinaryOperator;
        pos++;
        const right = parseLevel(level + 1);
        left = { type: "BinaryExpression", operator, left, right };
      }
      return left;
    };

    const parsePrimary = (): ASTNode => {
      const token = peek();
      switch (token.type) {
        case GTokenType.Number:
          pos++;
          return { type: "Literal", value: Number(token.value) };
        case GTokenType.String:
          pos++;
          return { type: "Literal", value: token.value };
        case GTokenType.Identifier:
          return parseIdentifierOrKeyword();
        case GTokenType.LeftParen: {
          checkCompilationLimit("grouping depth", ++groupingDepth, MAX_GROUPING_DEPTH);
          pos++;
          const inner = parseLevel(0);
          expect(GTokenType.RightParen);
          groupingDepth--;
          return inner;
        }
        default:
          throw error(`Unexpected token "${token.value}"`);
      }
    };

    const parseIdentifierOrKeyword = (): ASTNode => {
      const token = peek();
      pos++;
      if (keywordSet.has(token.value)) {
        if (token.value === "true") return { type: "Literal", value: true };
        if (token.value === "false") return { type: "Literal", value: false };
        if (token.value === "null") return { type: "Literal", value: null };
      }
      return { type: "Identifier", name: token.value };
    };

    const node = parseLevel(0);
    expect(GTokenType.End);
    checkAstLimits(node);
    return node;
  }

  return parse;
}
