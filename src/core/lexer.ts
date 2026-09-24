export enum TokenType {
  Number = "Number",
  String = "String",
  Identifier = "Identifier",
  Operator = "Operator",
  LeftParen = "LeftParen",
  RightParen = "RightParen",
  End = "End",
}

export interface Token {
  type: TokenType;
  value: string;
  position: number;
}

const OPERATORS: ReadonlyArray<string> = [
  "===",
  "!==",
  ">=",
  "<=",
  "==",
  "!=",
  "&&",
  "||",
  "+",
  "-",
  "*",
  "/",
  "%",
  ">",
  "<",
];

export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < input.length) {
    const char = input[index];

    if (/\s/.test(char)) {
      index++;
      continue;
    }

    if (char === "(") {
      tokens.push({ type: TokenType.LeftParen, value: char, position: index });
      index++;
      continue;
    }

    if (char === ")") {
      tokens.push({ type: TokenType.RightParen, value: char, position: index });
      index++;
      continue;
    }

    if (char === "'" || char === '"') {
      const token = readStringLiteral(input, index);
      tokens.push(token);
      index = token.position + token.value.length + 2;
      continue;
    }

    const numberMatch = /^\d+(\.\d+)?/.exec(input.slice(index));
    if (numberMatch) {
      tokens.push({
        type: TokenType.Number,
        value: numberMatch[0],
        position: index,
      });
      index += numberMatch[0].length;
      continue;
    }

    const identifierMatch = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(input.slice(index));
    if (identifierMatch) {
      tokens.push({
        type: TokenType.Identifier,
        value: identifierMatch[0],
        position: index,
      });
      index += identifierMatch[0].length;
      continue;
    }

    const operator = OPERATORS.find((op) => input.startsWith(op, index));
    if (operator) {
      tokens.push({ type: TokenType.Operator, value: operator, position: index });
      index += operator.length;
      continue;
    }

    throw new Error(`Неизвестный символ "${char}" на позиции ${index}`);
  }

  tokens.push({ type: TokenType.End, value: "", position: input.length });
  return tokens;
}

function readStringLiteral(input: string, start: number): Token {
  const quote = input[start];
  let index = start + 1;
  while (index < input.length && input[index] !== quote) {
    index++;
  }
  if (index >= input.length) {
    throw new Error(`Незакрытая строка, начатая на позиции ${start}`);
  }
  return {
    type: TokenType.String,
    value: input.slice(start + 1, index),
    position: start,
  };
}