# Контрольный пример платформы DSL

## Показ в браузере

1. На странице «Правила» создайте активное правило «Порог» с выражением `x > (2 * 5)`. Сохраните, введите `{"x":12}` в «Данные для проверки (JSON)» и выполните. Получится `true`. В технических подробностях откройте AST и сравните пять узлов с тремя.
2. Измените выражение на `x > (3 * 5)`. Сохраните и выполните на прежних данных. Получится `false`. В «Истории проверок» откройте «Подробнее» у обеих строк и сравните версии правила.
3. Создайте активное правило `1 + 2 * 3` и выполните на `{}`. Получится `7`. Откройте «Дополнительно» → «Язык выражений» → «Изменить определение». Сохраните копию исходного JSON. Поменяйте местами последние два уровня `precedence`, проверьте JSON и примените грамматику. Повторный запуск даст `9`, версия правила сохранится, а версия грамматики вырастет.
4. Уберите `*` из определения и снова нажмите «Применить новую грамматику». Страница покажет несовместимые правила, повторное исполнение по-прежнему даст `9`. «Восстановить текст» восстановит редактор до последнего загруженного определения. Для возврата исходных приоритетов опубликуйте сохранённую копию.

## Протокол HTTP от 3 декабря 2026 года

Прогон на Windows, Node.js 24.15.0 и PostgreSQL 18.1. В корне проекта выполните `npm.cmd run build`, затем `pwsh -NoProfile -File scripts/qa-postgres.ps1`. Скрипт создаёт временный кластер, проводит регрессию и запускает пример в отдельной пустой БД без seed. Для другого каталога PostgreSQL передайте `-PgBin`. Этапы ниже прошли на одном экземпляре собранного сервера без перезапуска.

Для ручного повтора отправляйте запросы последовательно на адрес запущенного сервера с пустой демонстрационной БД. Для POST и PUT используйте `Content-Type: application/json`. Ниже приведены полные тела из фактического протокола. При повторении время вычисления будет другим. В журнале оно округлено до целых миллисекунд.

## Исходное состояние

Ожидаемый результат. Пустой реестр после миграций.

`GET /api/scripts` без тела.

Получено HTTP 200.

```json
{"ok":true,"scripts":[]}
```

## 1. Создание правила

Ожидаемый результат. Активное правило №1 версии 1, переменная x.

`POST /api/scripts`

```json
{"title":"Порог","code":"x > (2 * 5)"}
```

Получено HTTP 201.

```json
{"ok":true,"script":{"id":1,"title":"Порог","code":"x > (2 * 5)","version":1,"isActive":true,"requiredVariables":["x"]}}
```

## 2. Исполнение

Ожидаемый результат. При x = 12 сравнение с 10 даёт true, обе версии равны 1.

`POST /api/scripts/1/execute`

```json
{"context":{"x":12}}
```

Получено HTTP 200.

```json
{"ok":true,"scriptVersion":1,"grammarVersion":1,"nodesBefore":5,"nodesAfter":3,"result":true,"executionTimeMs":0.221}
```

## 3. Оптимизация

Ожидаемый результат. Справа от > произведение 2 * 5 превращается в литерал 10, дерево сокращается с пяти узлов до трёх.

`GET /api/scripts/1/ast` без тела.

Получено HTTP 200.

```json
{"ok":true,"originalAst":{"type":"BinaryExpression","operator":">","left":{"type":"Identifier","name":"x"},"right":{"type":"BinaryExpression","operator":"*","left":{"type":"Literal","value":2},"right":{"type":"Literal","value":5}}},"optimizedAst":{"type":"BinaryExpression","operator":">","left":{"type":"Identifier","name":"x"},"right":{"type":"Literal","value":10}},"scriptVersion":1,"grammarVersion":1,"nodesBefore":5,"nodesAfter":3}
```

## 4. Горячая замена правила

Ожидаемый результат. Для того же id сохраняется порог 15, версия текста увеличивается до 2.

`PUT /api/scripts/1`

```json
{"code":"x > (3 * 5)"}
```

Получено HTTP 200.

```json
{"ok":true,"script":{"id":1,"title":"Порог","code":"x > (3 * 5)","version":2,"isActive":true,"requiredVariables":["x"]}}
```

## 5. Повторное исполнение

Ожидаемый результат. На том же сервере и контексте получается false, версии 2/1.

`POST /api/scripts/1/execute`

```json
{"context":{"x":12}}
```

Получено HTTP 200.

```json
{"ok":true,"scriptVersion":2,"grammarVersion":1,"nodesBefore":5,"nodesAfter":3,"result":false,"executionTimeMs":0.015}
```

## 6. Совместимая замена грамматики

Ожидаемый результат. Правило №2 даёт 7 при стандартном приоритете. После обмена уровнями сложения и умножения текст остаётся версии 1, грамматика получает версию 2, результат равен 9.

`POST /api/scripts`

```json
{"title":"Приоритет","code":"1 + 2 * 3"}
```

Получено HTTP 201.

```json
{"ok":true,"script":{"id":2,"title":"Приоритет","code":"1 + 2 * 3","version":1,"isActive":true,"requiredVariables":[]}}
```

`POST /api/scripts/2/execute`

```json
{"context":{}}
```

Получено HTTP 200.

```json
{"ok":true,"scriptVersion":1,"grammarVersion":1,"nodesBefore":5,"nodesAfter":1,"result":7,"executionTimeMs":0.01}
```

`GET /api/grammar` без тела.

Получено HTTP 200.

```json
{"ok":true,"grammar":{"version":1,"definition":{"name":"default-dsl","literals":{"number":true,"string":true,"booleanKeywords":["true","false","null"]},"identifier":{"pattern":"[a-zA-Z_][a-zA-Z0-9_]*"},"grouping":{"left":"(","right":")"},"precedence":[{"operators":["||"]},{"operators":["&&"]},{"operators":["==","!=","===","!=="]},{"operators":[">","<",">=","<="]},{"operators":["+","-"]},{"operators":["*","/","%"]}]}}}
```

`PUT /api/grammar`

```json
{"definition":{"name":"default-dsl","literals":{"number":true,"string":true,"booleanKeywords":["true","false","null"]},"identifier":{"pattern":"[a-zA-Z_][a-zA-Z0-9_]*"},"grouping":{"left":"(","right":")"},"precedence":[{"operators":["||"]},{"operators":["&&"]},{"operators":["==","!=","===","!=="]},{"operators":[">","<",">=","<="]},{"operators":["*","/","%"]},{"operators":["+","-"]}]}}
```

Получено HTTP 200.

```json
{"ok":true,"grammar":{"id":1,"version":2}}
```

`POST /api/scripts/2/execute`

```json
{"context":{}}
```

Получено HTTP 200.

```json
{"ok":true,"scriptVersion":1,"grammarVersion":2,"nodesBefore":5,"nodesAfter":1,"result":9,"executionTimeMs":0.012}
```

## 7. Отклонение несовместимого обновления

Ожидаемый результат. Удаление * даёт 409 и идентификаторы обоих правил. При повторном запуске сохраняются результат 9 и версии 1/2.

`PUT /api/grammar`

```json
{"definition":{"name":"default-dsl","literals":{"number":true,"string":true,"booleanKeywords":["true","false","null"]},"identifier":{"pattern":"[a-zA-Z_][a-zA-Z0-9_]*"},"grouping":{"left":"(","right":")"},"precedence":[{"operators":["||"]},{"operators":["&&"]},{"operators":["==","!=","===","!=="]},{"operators":[">","<",">=","<="]},{"operators":["/","%"]},{"operators":["+","-"]}]}}
```

Получено HTTP 409.

```json
{"ok":false,"error":"Грамматика несовместима с активными правилами","incompatible":[{"id":1,"title":"Порог","error":"Unknown character \"*\" at position 7"},{"id":2,"title":"Приоритет","error":"Unknown character \"*\" at position 6"}],"rolledBackTo":2}
```

`POST /api/scripts/2/execute`

```json
{"context":{}}
```

Получено HTTP 200.

```json
{"ok":true,"scriptVersion":1,"grammarVersion":2,"nodesBefore":5,"nodesAfter":1,"result":9,"executionTimeMs":0.022}
```

## 8. Ошибка входных данных

Ожидаемый результат. Массив вместо объекта даёт HTTP 400 до входа в интерпретатор.

`POST /api/scripts/1/execute`

```json
{"context":[]}
```

Получено HTTP 400.

```json
{"ok":false,"error":"context должен быть JSON-объектом"}
```

## 9. Журнал исполнения

Ожидаемый результат. Пять строк в обратном порядке. Результаты 9, 9, 7, false, true и исторические версии совпадают с соответствующими ответами. Отказ валидации строку не создаёт.

`GET /api/logs` без тела.

Получено HTTP 200.

```json
{
  "ok": true,
  "logs": [
    {
      "id": 5,
      "scriptId": 2,
      "scriptVersion": 1,
      "grammarVersion": 2,
      "inputData": {},
      "result": 9,
      "executionTimeMs": 0,
      "nodesBefore": 5,
      "nodesAfter": 1,
      "status": "ok",
      "errorMessage": null,
      "errorCode": null,
      "script": {
        "id": 2,
        "title": "Приоритет",
        "version": 1
      }
    },
    {
      "id": 4,
      "scriptId": 2,
      "scriptVersion": 1,
      "grammarVersion": 2,
      "inputData": {},
      "result": 9,
      "executionTimeMs": 0,
      "nodesBefore": 5,
      "nodesAfter": 1,
      "status": "ok",
      "errorMessage": null,
      "errorCode": null,
      "script": {
        "id": 2,
        "title": "Приоритет",
        "version": 1
      }
    },
    {
      "id": 3,
      "scriptId": 2,
      "scriptVersion": 1,
      "grammarVersion": 1,
      "inputData": {},
      "result": 7,
      "executionTimeMs": 0,
      "nodesBefore": 5,
      "nodesAfter": 1,
      "status": "ok",
      "errorMessage": null,
      "errorCode": null,
      "script": {
        "id": 2,
        "title": "Приоритет",
        "version": 1
      }
    },
    {
      "id": 2,
      "scriptId": 1,
      "scriptVersion": 2,
      "grammarVersion": 1,
      "inputData": {
        "x": 12
      },
      "result": false,
      "executionTimeMs": 0,
      "nodesBefore": 5,
      "nodesAfter": 3,
      "status": "ok",
      "errorMessage": null,
      "errorCode": null,
      "script": {
        "id": 1,
        "title": "Порог",
        "version": 2
      }
    },
    {
      "id": 1,
      "scriptId": 1,
      "scriptVersion": 1,
      "grammarVersion": 1,
      "inputData": {
        "x": 12
      },
      "result": true,
      "executionTimeMs": 0,
      "nodesBefore": 5,
      "nodesAfter": 3,
      "status": "ok",
      "errorMessage": null,
      "errorCode": null,
      "script": {
        "id": 1,
        "title": "Порог",
        "version": 2
      }
    }
  ]
}
```
