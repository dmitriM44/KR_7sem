# Формат декларативного описания грамматики

Грамматика DSL задаётся JSON-объектом (хранится в `src/core/grammar/default-grammar.json` и в таблице `grammar_versions.definition`). Парсер строится из описания в runtime (table-driven, без генерации кода и внешних зависимостей).

## Схема

```json
{
  "name": "default-dsl",
  "literals": {
    "number": true,
    "string": true,
    "booleanKeywords": ["true", "false", "null"]
  },
  "identifier": {
    "pattern": "[a-zA-Z_][a-zA-Z0-9_]*"
  },
  "grouping": {
    "left": "(",
    "right": ")"
  },
  "precedence": [
    { "operators": ["||"] },
    { "operators": ["&&"] },
    { "operators": ["==", "!=", "===", "!=="] },
    { "operators": [">", "<", ">=", "<="] },
    { "operators": ["+", "-"] },
    { "operators": ["*", "/", "%"] }
  ]
}
```

## Поля
- `name` (string, non-empty) — имя грамматики.
- `literals.number` (boolean) — поддержка числовых литералов (`\d+(\.\d+)?`).
- `literals.string` (boolean) — строковые литералы в одинарных/двойных кавычках.
- `literals.booleanKeywords` (string[]) — идентификаторы, трактуемые как литералы (`true/false/null`).
- `identifier.pattern` (string) — regex-исходник имени идентификатора (валидируется при загрузке).
- `grouping.left/right` (string) — токены группировки (скобки).
- `precedence` (array, non-empty) — уровни бинарных операторов **от низшего к высшему** приоритету. Каждый уровень: `{ "operators": string[] }`, операторы левоассоциативны. Операторы не должны дублироваться между уровнями.

## Типы узлов AST (фиксированные)
Независимо от грамматики результат парсинга — дерево из узлов:
- `Literal { type:"Literal", value: string|number|boolean|null }`
- `Identifier { type:"Identifier", name: string }`
- `BinaryExpression { type:"BinaryExpression", operator, left, right }`

## Валидация
`validateGrammarDefinition` / `assertValidGrammar` (`src/core/grammar/definition.ts`) проверяют структуру, типы, корректность regex, непустоту уровней и уникальность операторов. При ошибке выбрасывается/возвращается понятное сообщение (`Invalid grammar definition: ...`).

## Принцип работы парсера
1. Токенизатор собирает множество операторов из `precedence`, матчинг выполняется по убыванию длины (чтобы `===` распознавался раньше `==`).
2. Парсер обходит уровни приоритета рекурсивно: уровень `i` разбирает цепочку операторов уровня `i`, операндами служит уровень `i+1`; базовый уровень — primary (литерал/идентификатор/группировка).
3. При `PUT /api/grammar` новая грамматика валидируется, проверяется на совместимость с активными правилами, сохраняется как новая активная версия и активируется в памяти.
