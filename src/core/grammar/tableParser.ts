import { ASTNode, BinaryExpression, BinaryOperator } from "../ast";
import { GrammarDefinition } from "./definition";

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
 * Table-driven (precedence-climbing) parser built from a declarative GrammarDefinition.
 *
 * Design choice: instead of generating source code or depending on a parser-generator
 * library, we interpret the grammar description at runtime. A small tokenizer derives its
 * operator set from the precedence table, and a single recursive function walks precedence
 * levels from lowest to highest binding power. This keeps the implementation dependency-free,
 * makes hot-replacement trivial (swap the definition, get a new parse function), and is
 * sufficient for the expression grammar used by this DSL.
 */
export function createTableDrivenParser(grammar: GrammarDefinition): (input: string) => ASTNode {
  const operators = grammar.precedence.flatMap((l) => l.operators);
  const operatorsByLength = [...operators].sort((a, b) => b.length - a.length);
  const identifierRe = new RegExp(`^${grammar.identifier.pattern}`);
  const keywordSet = new Set(grammar.literals.booleanKeywords);

  function tokenize(input: string): GToken[] {
    const tokens: GToken[] = [];
    let index = 0;

    while (index < input.length) {
      const char = input[index];

      if (/\s/.test(char)) {
        index++;
        continue;
      }

      if (char === grammar.grouping.left) {
        tokens.push({ type: GTokenType.LeftParen, value: char, position: index });
        index++;
        continue;
      }

      if (char === grammar.grouping.right) {
        tokens.push({ type: GTokenType.RightParen, value: char, position: index });
        index++;
        continue;
      }

      if (grammar.literals.string && (char === "'" || char === '"')) {
        const token = readStringLiteral(input, index);
        tokens.push(token);
        index = token.position + token.value.length + 2;
        continue;
      }

      if (grammar.literals.number) {
        const numberMatch = /^\d+(\.\d+)?/.exec(input.slice(index));
        if (numberMatch) {
          tokens.push({ type: GTokenType.Number, value: numberMatch[0], position: index });
          index += numberMatch[0].length;
          continue;
        }
      }

      const identifierMatch = identifierRe.exec(input.slice(index));
      if (identifierMatch) {
        tokens.push({ type: GTokenType.Identifier, value: identifierMatch[0], position: index });
        index += identifierMatch[0].length;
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
      if (level >= grammar.precedence.length) {
        return parsePrimary();
      }
      const ops = new Set(grammar.precedence[level].operators);
      let left = parseLevel(level + 1);
      while (peek().type === GTokenType.Operator && ops.has(peek().value)) {
        const operator = peek().value as BinaryOperator;
        pos++;
        const right = parseLevel(level + 1);
        left = { type: "BinaryExpression", operator, left, right } as BinaryExpression;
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
        case GTokenType.LeftParen:
          pos++;
          const inner = parseLevel(0);
          expect(GTokenType.RightParen);
          return inner;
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
    return node;
  }

  return parse;
}
