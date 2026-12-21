# HTTP API

Тела запросов и ответов используют JSON. Для POST и PUT с телом передавайте `Content-Type: application/json`. Предел тела 64 КиБ, идентификатор в пути — десятичное целое от 1 до 2147483647 без ведущих нулей. В таблице указаны поля успешного ответа. Все маршруты /api, кроме ping, добавляют `ok: true`.

| Метод и маршрут | Вход | Статус и поля ответа |
|---|---|---|
| GET /health | — | 200, `{status:"ok"}`, живость процесса |
| GET /api/ping | — | 200, `{message:"pong",timestamp}`, время ISO 8601 |
| GET /api/scripts | — | 200, `scripts: Script[]` по возрастанию id |
| POST /api/scripts | `{title,code,isActive?}`, по умолчанию активно | 201, `script: Script` |
| PUT /api/scripts/:id | Объект с одним или несколькими из `title,code,isActive` | 200, `script: Script`. Версия увеличивается только при отличающемся тексте |
| POST /api/scripts/:id/reload | Без параметров | 200, `id,version,isActive,grammarVersion`. Для выключенного правила версия грамматики null |
| GET /api/scripts/:id/ast | — | 200, `originalAst,optimizedAst,scriptVersion,grammarVersion,nodesBefore,nodesAfter` |
| POST /api/scripts/:id/execute | `{context?: object}`, отсутствующий context означает пустой объект | 200, `result,executionTimeMs,scriptVersion,grammarVersion,nodesBefore,nodesAfter` |
| GET /api/grammar | — | 200, `grammar: {version,definition}`, включая встроенную v1 при пустой БД |
| PUT /api/grammar | `{definition}`, полный объект из [формата грамматики](grammar.md) | 200, `grammar: {id,version}` |
| GET /api/logs | — | 200, `logs`, последние 100 по убыванию id |

Script содержит числовые id и version, непустой строковый title, строковый code, булево isActive и массив строк requiredVariables. При записи code ограничен 10000 кодовыми единицами UTF-16. Имена отсортированы и включают ссылки из условно пропускаемых ветвей. Для выключенного правила, несовместимого с текущей грамматикой, список пуст. Публикация грамматики сохраняет версии текстов правил. Для идентификации исполняемого AST используются вместе scriptVersion и grammarVersion.

Запись журнала содержит id, scriptId, scriptVersion, grammarVersion, inputData, result, executionTimeMs, nodesBefore, nodesAfter, status, errorCode, errorMessage и текущую связь script с полями id, title, version. Историческая версия правила находится в scriptVersion. Для прежних записей версии и счётчики могут быть null. Время вычисления в ответе округлено до тысячной миллисекунды, в БД — до целой. При успехе null и нечисловые результаты NaN и ±Infinity передаются и сохраняются как JSON null, а -0 как 0. При ошибке выполнения result в PostgreSQL содержит SQL NULL. Сериализация литералов в AST следует тем же правилам JSON.

## Ошибки

Формат ошибки — `{ok:false,error:string}` с дополнительными полями в перечисленных случаях.

| Статус | Условие и дополнительные поля |
|---|---|
| 400 | Некорректный id, тип поля, JSON или context (включая null и массив). Ошибка DSL содержит code равный INVALID_DSL или DSL_COMPILATION_LIMIT |
| 400 | Ошибка определения грамматики содержит rolledBackTo |
| 400 | Ошибка интерпретатора содержит версии и счётчики снимка, code равен EXECUTION_ERROR или MISSING_VARIABLE. Для MISSING_VARIABLE поле details содержит variable, required, provided, suggestions (остальные отсутствующие имена) |
| 404 | Правило по указанному id отсутствует |
| 409 | Исполнение или запрос AST выключенного правила. При конфликте грамматики возвращаются rolledBackTo и incompatible — массив объектов id, title, error |
| 413 | Тело больше 64 КиБ |
| 500 | Ошибка хранения, в том числе записи журнала. Клиент получает успешное исполнение только после подтверждения записи |
| 503 | Снимок временно недоступен или требуется восстановление состояния после неопределённого исхода записи |

Ошибки валидации и отказы до начала вычисления не создают запись выполнения. Историю AST по номеру версии API не хранит. Для просмотра актуального AST используйте версии из ответа /ast.
