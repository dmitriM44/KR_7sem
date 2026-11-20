# Архитектура DSL-платформы

## Поток данных
1. **Определение языка**: активная грамматика хранится в БД (`grammar_versions`) и загружается при старте; на её основе строится table-driven парсер (горячая замена через `PUT /api/grammar` пересоздаёт парсер, не трогая кэш скомпилированных правил).
2. **Компиляция правила**: `DSL-текст -> Lexer/Parser (по активной грамматике) -> AST -> Pipeline оптимизаций -> CompiledScript (AST + nodesBefore/nodesAfter)`.
3. **Кэш**: `ScriptCache` хранит скомпилированные правила в `Map<id, CompiledScript>`; при старте загружаются активные правила из БД; `reloadScript` пересобирает AST и атомарно заменяет запись.
4. **Исполнение**: `POST /execute` берёт скомпилированный AST из кэша, вычисляет результат интерпретатором по JSON-контексту, логирует время в `execution_logs` и возвращает `result`, `executionTimeMs`, `nodesBefore`, `nodesAfter`.

## Слои
- **Core (`src/core`)**: модель AST, декларативная грамматика и table-driven парсер (`grammar/*`), эталонный парсер (`parser.ts`), интерпретатор (`evaluator.ts`), утилиты AST (`astUtils.ts`), оптимизации (`optimizer.ts`, `passes/*`), кэш (`cache.ts`).
- **API (`src/api`)**: Express-приложение, REST-эндпоинты, раздача веб-интерфейса.
- **DB (`src/db`, `prisma/`)**: Prisma-клиент, схема, миграции, сид.
- **UI (`public/`)**: статические страницы (дашборд, реестр, редактор с hot reload, журнал).
- **Scripts/Docs (`scripts/`, `docs/`)**: бенчмарк и документация.

## Оптимизации (пайплайн, до фиксированной точки)
- Constant folding (свёртка констант, в т.ч. деление/модуль на 0 не сворачиваются).
- Logical simplification: короткое замыкание констант (`true&&y→y`, `false&&y→false`, `false||y→y`, `true||y→true`), устранение избыточных сравнений (`x>5 && x>3 → x>5`), идемпотентность в цепочках.
- CSE / устранение идентичных поддеревьев: `a&&a→a`, `x==x→true`, `(x+1)-(x+1)→0` и др. семантически эквивалентные упрощения.

## Схема БД (PostgreSQL, Prisma)

| Таблица | Назначение | Ключевые поля |
|---|---|---|
| `dsl_scripts` | Правила DSL | id, title, code, version, is_active, created_at |
| `execution_logs` | Журнал исполнений | id, script_id(FK), input_data(JSON), result(JSON), execution_time_ms |
| `grammar_versions` | Версии определений языка | id, definition(JSON), version, is_active, created_at |

## Диаграмма

```mermaid
flowchart TD
    subgraph DB[PostgreSQL / Prisma]
      GV[(grammar_versions)]
      DS[(dsl_scripts)]
      EL[(execution_logs)]
    end

    subgraph Core[Core]
      GD[Grammar definition JSON]
      TP[Table-driven Parser]
      OP[Optimizer pipeline\nfold + logical + CSE]
      EV[Evaluator]
      SC[(ScriptCache Map)]
    end

    subgraph API[Express API]
      PG[PUT /api/grammar]
      PS[POST/PUT /api/scripts]
      EX[POST /api/scripts/:id/execute]
    end

    GV -->|active on start| GD
    GD --> TP
    PG -->|validate+compat+rollback| GD
    PG -->|activate new version| GV

    DS -->|load/reload| TP
    TP -->|AST| OP -->|CompiledScript| SC
    PS -->|compile+reload| SC

    EX -->|get compiled AST| SC
    SC -->|AST| EV -->|result| EX
    EX -->|nodesBefore/nodesAfter,time| Client
    EX -->|write log| EL

    note1[Hot grammar reload: parser recreated,\ncompiled cache untouched]:::note
    PG -.-> note1
    classDef note fill:#fff7d6,stroke:#e0c36a,color:#333;
```

## Горячая замена
- **Правил**: `PUT /api/scripts/:id` и `reloadScript` — пересборка и атомарная замена в `Map` без рестарта.
- **Языка**: `PUT /api/grammar` — валидация определения, проверка парсинга всех активных правил новой грамматикой; при несовместимости откат (предыдущая версия остаётся активной) с записью в лог; при успехе — новая версия в БД, пересоздание парсера в памяти. Уже скомпилированный кэш не изменяется.
