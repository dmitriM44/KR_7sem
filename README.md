# DSL Platform — платформа для построения и исполнения DSL

Учебный проект: «Разработка платформы для построения и исполнения DSL с поддержкой горячей замены и оптимизации запросов».

## Стек
- Node.js 24, TypeScript 5 (strict, `noUnusedLocals`/`noUnusedParameters`)
- Express 4, Prisma 6, PostgreSQL 18
- Тесты: `node:test` (`ts-node/register`)

## Быстрый старт
1. Установите зависимости:
   ```bash
   npm install
   ```
2. Подготовьте PostgreSQL и создайте `.env` (не коммитится) из примера:
   ```bash
   cp .env.example .env
   # задайте DATABASE_URL, например:
   # DATABASE_URL="postgresql://dsl_app:11111@localhost:5432/dsl_platform?schema=public"
   ```
3. Примените миграции и сид:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Запустите сервер:
   ```bash
   npm run dev
   # http://localhost:3000
   ```

## Команды
- `npm run dev` — запуск сервера (ts-node)
- `npm run build` — сборка в `dist/`
- `npm start` — запуск собранной версии
- `npm run typecheck` — проверка типов (`tsc --noEmit`)
- `npm test` — unit-тесты
- `npm run db:migrate` — миграции Prisma
- `npm run db:seed` — начальные данные (грамматика, правила, логи)
- `npm run bench` — бенчмарк оптимизаций (10k выполнений, p50/p95)

## Возможности
- **DSL-конвейер:** текст → лексер/парсер → AST → оптимизатор → ScriptCache → evaluator.
- **Декларативная грамматика:** JSON-описание токенов/операторов/приоритетов + table-driven парсер. Hot-reload через `PUT /api/grammar` с проверкой совместимости активных правил и откатом при конфликте; скомпилированный кэш правил не затрагивается.
- **Hot-reload правил:** `PUT /api/scripts/:id` увеличивает версию и атомарно обновляет AST в памяти без перезапуска процесса.
- **Оптимизации:** constant folding, логическое упрощение, CSE/удаление идентичных поддеревьев. `/execute` возвращает `nodesBefore/nodesAfter`.
- **Контракт контекста:** API возвращает `requiredVariables` для правил; при отсутствии переменной — структурированная ошибка `MISSING_VARIABLE` (400) с `details.variable/required/provided/suggestions`.
- **Наблюдаемость:** журнал выполнений хранит версию правила/грамматики, статус, время, узлы до/после, код/сообщение ошибки.
- **Веб-интерфейс:** дашборд, реестр, редактор DSL (сохранить+hot reload, выполнить, пример контекста под правило), журнал.

## Пример: правило VIP
Правило: `vip && total >= 10000`  
Контекст:
```json
{ "vip": true, "total": 15000 }
```
Если передать контекст от другого правила (например `{"order_total": 6000}`), API вернёт 400 с `code: "MISSING_VARIABLE"` и подсказкой, какие переменные требуются.

## API (основные)
- `GET /api/scripts` — список правил (+ `requiredVariables`)
- `POST /api/scripts` — создать правило (`title`, `code`, `isActive?`)
- `PUT /api/scripts/:id` — обновить, инкремент версии при смене `code`, hot reload
- `POST /api/scripts/:id/execute` — выполнить (`{ "context": {...} }`), возвращает `result`, `executionTimeMs`, `nodesBefore/nodesAfter`, пишет лог
- `POST /api/scripts/:id/reload` — перечитать правило из БД в кэш
- `GET /api/logs` — журнал выполнений
- `PUT /api/grammar` — hot-reload грамматики (`{ "definition": {...} }`), 409 при несовместимости

## Документация
- `docs/architecture.md` — архитектура, поток данных, схема БД, Mermaid.
- `docs/grammar.md` — формат описания грамматики.
- `docs/benchmarks.md` — методика и результаты бенчмарка.
- `results.txt` — сводка результатов.
- `PROGRESS.md` — прогресс по шагам.
