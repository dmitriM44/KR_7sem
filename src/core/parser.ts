import { ASTNode, BinaryExpression, BinaryOperator } from "./ast";
import { checkAstLimits } from "./astUtils";
import { Token, TokenType, tokenize } from "./lexer";
import { checkCompilationLimit, MAX_GROUPING_DEPTH } from "./limits";

export function parse(input: string): ASTNode {
  const tokens = tokenize(input);
  const parser = new Parser(tokens);
  const node = parser.parseExpression();
  parser.expect(TokenType.End);
  checkAstLimits(node);
  return node;
}

export class Parser {
  private position = 0;
  private groupingDepth = 0;

  constructor(private readonly tokens: Token[]) {}

  parseExpression(): ASTNode {
    return this.parseLogicalOr();
  }

  private peek(): Token {
    return this.tokens[this.position];
  }

  private matchOperator(...values: string[]): string | null {
    const token = this.peek();
    if (token.type !== TokenType.Operator) {
      return null;
    }
    if (values.length === 0 || values.includes(token.value)) {
      this.position++;
      return token.value;
    }
    return null;
  }

  expect(type: TokenType): Token {
    const token = this.peek();
    if (token.type !== type) {
      throw this.error(`Ожидался токен ${type}, получен "${token.value}"`);
    }
    this.position++;
    return token;
  }

  private error(message: string): Error {
    const token = this.peek();
    return new Error(`${message} (позиция ${token.position})`);
  }

  private parseLogicalOr(): ASTNode {
    let left = this.parseLogicalAnd();
    while (this.matchOperator("||")) {
      const right = this.parseLogicalAnd();
      left = this.binary("||", left, right);
    }
    return left;
  }

  private parseLogicalAnd(): ASTNode {
    let left = this.parseEquality();
    while (this.matchOperator("&&")) {
      const right = this.parseEquality();
      left = this.binary("&&", left, right);
    }
    return left;
  }

  private parseEquality(): ASTNode {
    let left = this.parseComparison();
    while (true) {
      const operator = this.matchOperator("==", "!=", "===", "!==");
      if (!operator) {
        break;
      }
      const right = this.parseComparison();
      left = this.binary(operator as BinaryOperator, left, right);
    }
    return left;
  }

  private parseComparison(): ASTNode {
    let left = this.parseAdditive();
    while (true) {
      const operator = this.matchOperator(">", "<", ">=", "<=");
      if (!operator) {
        break;
      }
      const right = this.parseAdditive();
      left = this.binary(operator as BinaryOperator, left, right);
    }
    return left;
  }

  private parseAdditive(): ASTNode {
    let left = this.parseMultiplicative();
    while (true) {
      const operator = this.matchOperator("+", "-");
      if (!operator) {
        break;
      }
      const right = this.parseMultiplicative();
      left = this.binary(operator as BinaryOperator, left, right);
    }
    return left;
  }

  private parseMultiplicative(): ASTNode {
    let left = this.parsePrimary();
    while (true) {
      const operator = this.matchOperator("*", "/", "%");
      if (!operator) {
        break;
      }
      const right = this.parsePrimary();
      left = this.binary(operator as BinaryOperator, left, right);
    }
    return left;
  }

  private parsePrimary(): ASTNode {
    const token = this.peek();

    switch (token.type) {
      case TokenType.Number:
        this.position++;
        return { type: "Literal", value: Number(token.value) };
      case TokenType.String:
        this.position++;
        return { type: "Literal", value: token.value };
      case TokenType.Identifier:
        return this.parseIdentifierOrKeyword();
      case TokenType.LeftParen: {
        checkCompilationLimit("grouping depth", ++this.groupingDepth, MAX_GROUPING_DEPTH);
        this.position++;
        const inner = this.parseLogicalOr();
        this.expect(TokenType.RightParen);
        this.groupingDepth--;
        return inner;
      }
      default:
        throw this.error(`Неожиданный токен "${token.value}"`);
    }
  }

  private parseIdentifierOrKeyword(): ASTNode {
    const token = this.peek();
    this.position++;

    switch (token.value) {
      case "true":
        return { type: "Literal", value: true };
      case "false":
        return { type: "Literal", value: false };
      case "null":
        return { type: "Literal", value: null };
      default:
        return { type: "Identifier", name: token.value };
    }
  }

  private binary(operator: BinaryOperator, left: ASTNode, right: ASTNode): BinaryExpression {
    return { type: "BinaryExpression", operator, left, right };
  }
}