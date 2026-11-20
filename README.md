# DSL Platform — платформа построения и исполнения DSL

Курсовая работа: «Разработка платформы для построения и исполнения DSL с поддержкой горячей замены и оптимизации запросов».

## Стек
- Node.js 24, TypeScript 5 (strict, `noUnusedLocals`/`noUnusedParameters`)
- Express 4, Prisma 6, PostgreSQL 18
- Тесты: `node:test` (`ts-node/register`), без внешних test-фреймворков

## Быстрый старт
1. Установить зависимости:
   ```bash
   npm install
   ```
2. Настроить БД (PostgreSQL). Создать `.env` (не коммитить) на основе примера:
   ```bash
   cp .env.example .env
   # задать DATABASE_URL, например:
   # DATABASE_URL="postgresql://dsl_app:11111@localhost:5432/dsl_platform?schema=public"
   ```
3. Применить миграции и сид:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Запуск в режиме разработки:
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
- `npm run db:seed` — тестовые данные (правила, логи, активная грамматика)
- `npm run bench` — бенчмарк оптимизации (10k исполнений, p50/p95)

## Возможности
- Декларативная грамматика DSL в JSON (токены, операторы, приоритеты) + table-driven парсер, hot-reload определения языка (`PUT /api/grammar`) с проверкой совместимости и откатом.
- Hot-reload правил (`PUT /api/scripts/:id`, `reloadScript`) — атомарная замена в кэше без рестарта процесса.
- Оптимизации: constant folding, логическое упрощение, CSE/устранение идентичных поддеревьев; ответ `/execute` содержит `nodesBefore/nodesAfter`.
- REST API: CRUD/исполнение правил, логи, грамматика. Веб-интерфейс: дашборд, реестр, редактор, журнал.

## Документация
- `docs/architecture.md` — архитектура, поток данных, схема БД, Mermaid.
- `docs/grammar.md` — формат описания грамматики.
- `docs/benchmarks.md` — методика и результаты бенчмарка.
- `results.txt` — сводка результатов.
- `PROGRESS.md` — прогресс по задачам.
