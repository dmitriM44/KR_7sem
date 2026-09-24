export type ASTNode = LiteralExpression | IdentifierExpression | BinaryExpression;

export interface LiteralExpression {
  type: "Literal";
  value: string | number | boolean | null;
}

export interface IdentifierExpression {
  type: "Identifier";
  name: string;
}

export type BinaryOperator =
  | "+"
  | "-"
  | "*"
  | "/"
  | "%"
  | ">"
  | "<"
  | ">="
  | "<="
  | "=="
  | "!="
  | "==="
  | "!=="
  | "&&"
  | "||";

export interface BinaryExpression {
  type: "BinaryExpression";
  operator: BinaryOperator;
  left: ASTNode;
  right: ASTNode;
}