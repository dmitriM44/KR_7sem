# PROGRESS

- [x] Инициализация проекта, TypeScript strict, базовая структура
- [x] Ядро DSL: AST, evaluator, lexer/parser, constant folding
- [x] Prisma + PostgreSQL: schema, миграции, seed
- [x] ScriptCache: загрузка активных правил, атомарный hot reload
- [x] REST API + минимальный web UI
- [x] Декларативная грамматика JSON + table-driven parser, grammar_versions, PUT /api/grammar с compatibility check/rollback
- [x] Оптимизации: logical simplification, CSE/identical subtrees, nodesBefore/nodesAfter в execute
- [x] Бенчмарк scripts/bench.ts + docs/benchmarks.md
- [x] Документация: architecture.md, grammar.md, README, results.txt

## Доработки (Session 2)
- [x] Контракт контекста: collectVariables, equiredVariables в API, структурированная ошибка MISSING_VARIABLE (400, details.variable/required/provided/suggestions)
- [x] UI редактора: показ требуемых переменных, автоподстановка примера контекста под выбранное правило, понятное сообщение об ошибке
- [x] Безопасность/лимиты: лимит тела JSON 64kb, макс. размер кода правила, проверка типа context, лимиты шагов/глубины evaluator
- [x] Наблюдаемость: ExecutionLog расширен (scriptVersion, grammarVersion, status, errorCode/errorMessage, nodesBefore/nodesAfter), логирование ошибок выполнения, журнал в UI

## Проверка
- 
pm run typecheck — ok
- 
pm test — 37 pass / 0 fail
