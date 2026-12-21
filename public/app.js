"use strict";

const byId = id => document.getElementById(id);
const json = value => JSON.stringify(value, null, 2);
const version = value => value == null ? "—" : "v" + value;
const ruleUrl = id => "/api/scripts/" + id;
const rulePage = id => "/editor?script=" + id;

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function link(label, href) {
  const node = element("a", label);
  node.href = href;
  return node;
}

function message(text, error = false) {
  byId("message").textContent = text;
  byId("message").classList.toggle("error", error);
}

async function api(url, method = "GET", body) {
  const options = { method };
  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(url, options);
  } catch (cause) {
    throw new Error("Не удалось связаться с сервером. Проверьте подключение и повторите действие.", { cause });
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const error = new Error(data?.error || "Сервер вернул неожиданный ответ");
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

function explain(error) {
  const { status, data } = error;
  if (!status) return error.message;
  if (!data || status >= 500) return "Сервер не смог выполнить действие. Попробуйте ещё раз.";
  if (status === 409 && data.incompatible?.length) {
    const titles = data.incompatible.map(rule => "«" + rule.title + "»").join(", ");
    return "Новая грамматика не применена: после изменения перестанут разбираться правила " +
      titles + ". Активная версия языка не изменилась.";
  }
  if (data.code === "MISSING_VARIABLE") {
    const { variable, suggestions = [] } = data.details;
    const field = "В данных нет значения для «" + variable + "». Добавьте поле " + variable + " в объект данных.";
    return suggestions.length ? field + " Проверьте также поля " + suggestions.join(", ") + "." : field;
  }
  if (data.code === "INVALID_DSL") return "Не удалось разобрать выражение. Проверьте операторы, скобки и значения.";
  if (data.code === "DSL_COMPILATION_LIMIT") return "Выражение слишком длинное или сложное. Сократите его и повторите.";
  if (data.code === "EXECUTION_ERROR") return "Не удалось вычислить выражение. Проверьте данные для проверки.";
  if (status === 404) return "Правило не найдено. Обновите список правил.";
  if (status === 409) return "Правило выключено. Включите его в настройках и сохраните.";
  if (status === 413) return "Отправленные данные слишком велики. Сократите их и повторите.";
  if (status === 400 && Object.hasOwn(data, "rolledBackTo")) {
    return "Определение языка не принято. Проверьте его поля и допустимые операторы.";
  }
  return "Проверьте введённые данные и повторите действие.";
}

function describeError(error) {
  return [
    error.status ? "HTTP " + error.status : "",
    error.data ? json(error.data) : "",
    error.cause?.message || (!error.data && error.status ? error.message : "")
  ].filter(Boolean).join("\n");
}

function clearRequestError() {
  byId("errorDetails").hidden = true;
  byId("errorDetails").open = false;
  byId("errorText").textContent = "";
}

let busy = false;
let syncControls = () => {};
async function task(work, { execution = false } = {}) {
  if (busy) return;
  busy = true;
  const controls = [...document.querySelectorAll("button,input,select,textarea")];
  const previous = controls.map(node => node.disabled);
  const focus = document.activeElement;
  controls.forEach(node => node.disabled = true);
  clearRequestError();
  message("Запрос выполняется…");
  try {
    message(await work() || "");
  } catch (error) {
    message(explain(error), true);
    const detail = describeError(error);
    if (execution) {
      byId("result").textContent = explain(error);
      byId("result").classList.add("error");
      byId("executionError").textContent = detail;
      byId("executionError").hidden = !detail;
    } else if (detail) {
      byId("errorText").textContent = detail;
      byId("errorDetails").hidden = false;
    }
  } finally {
    controls.forEach((node, index) => node.disabled = previous[index]);
    busy = false;
    syncControls();
    if (controls.includes(focus) && document.activeElement === document.body && !focus.disabled) {
      focus.focus({ preventScroll: true });
    }
  }
}

function table(target, headers, rows, empty) {
  if (!rows.length) {
    target.replaceChildren(element("p", empty));
    return;
  }
  const grid = document.createElement("table");
  const head = grid.createTHead().insertRow();
  for (const label of headers) {
    const heading = element("th", label);
    heading.scope = "col";
    head.append(heading);
  }
  const body = grid.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().append(value ?? "—");
  }
  target.replaceChildren(grid);
}

function snapshot(data) {
  return [
    "Версия правила: " + version(data.scriptVersion),
    "Версия грамматики: " + version(data.grammarVersion),
    "Узлов в AST до и после оптимизации: " + (data.nodesBefore ?? "—") + " → " + (data.nodesAfter ?? "—")
  ].join("\n");
}

function preview(value, limit) {
  const rendered = value.replace(/\s+/g, " ").trim();
  return rendered.length > limit ? rendered.slice(0, limit) + "…" : rendered;
}

async function registry() {
  const { scripts } = await api("/api/scripts");
  table(byId("registry"), ["Название", "Выражение", "Действие"], scripts.map(rule => {
    const name = element("div", rule.title);
    if (!rule.isActive) {
      const badge = element("span", "Выключено");
      badge.className = "pill";
      name.append(badge);
    }
    const open = link("Открыть", rulePage(rule.id));
    open.setAttribute("aria-label", "Открыть правило «" + rule.title + "»");
    return [name, element("code", preview(rule.code, 105)), open];
  }), "Правил пока нет. Создайте первое правило.");
}

function objectInput(id, label) {
  let value;
  try {
    value = JSON.parse(byId(id).value);
  } catch (cause) {
    throw new Error(label + " должны быть корректным JSON-объектом. Проверьте кавычки, запятые и скобки.", { cause });
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(label + " должны быть корректным JSON-объектом в фигурных скобках.");
  }
  return value;
}

function showLanguage(definition) {
  const { literals, identifier, grouping, precedence } = definition;
  const names = new RegExp("^(?:" + identifier.pattern + ")$");
  const keywords = literals.booleanKeywords.filter(word => names.test(word));
  const descriptions = [
    literals.number ? "числа" : "",
    literals.string ? "строки в кавычках" : "",
    keywords.length ? keywords.join(", ") : ""
  ].filter(Boolean);
  const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_";
  const tails = letters + "0123456789";
  const isName = word => names.test(word) && !keywords.includes(word);
  let sampleName = ["x", "total", ...letters].find(isName);
  // Supported identifier patterns can require a second character.
  for (const letter of letters) {
    if (sampleName) break;
    const tail = [...tails].find(char => isName(letter + char));
    if (tail) sampleName = letter + tail;
  }
  const literalExamples = [
    literals.number ? "12" : "",
    literals.string ? '"оплачен"' : "",
    ...keywords
  ].filter(Boolean);
  const operand = sampleName || literalExamples[0];
  const op = precedence.flatMap(level => level.operators).find(operator => operator === ">" || operator === "===");
  const examples = [
    operand && op ? operand + " " + op + " " + (literalExamples[0] || operand) : "",
    operand ? grouping.left + operand + grouping.right : "",
    ...literalExamples
  ].filter(Boolean);

  const target = byId("language");
  const priorities = element("div", "");
  table(priorities, ["Приоритет", "Операторы"], precedence.map((level, index) => [
    String(index + 1), element("code", level.operators.join("   "))
  ]));
  target.replaceChildren(
    element("p", "Литералы: " + (descriptions.join(", ") || "отключены") + "."),
    element("p", sampleName ?
      "Имя обращается к полю данных. Пример имени: " + sampleName + "." :
      "Текущее определение не допускает имена полей данных."),
    element("p", "Скобки " + grouping.left + " и " + grouping.right + " меняют порядок вычисления."),
    element("h3", "Приоритет операторов"),
    element("p", "Операции с большим номером сильнее связывают соседние части выражения. В пределах одного уровня группировка идёт слева направо."),
    priorities
  );
  if (examples.length) target.append(element("h3", "Примеры выражений"), element("pre", examples.slice(0, 3).join("\n")));
}

async function grammarPage() {
  const { grammar } = await api("/api/grammar");
  const input = byId("definition");
  let original;
  function show(definition, currentVersion) {
    original = json(definition);
    input.value = original;
    byId("definitionView").textContent = original;
    byId("version").textContent = "Активная версия языка: " + version(currentVersion);
    byId("identifierPattern").textContent = "Шаблон имени: " + definition.identifier.pattern;
    showLanguage(definition);
  }
  show(grammar.definition, grammar.version);
  syncControls = () => { byId("editDefinition").disabled = false; };
  byId("editDefinition").onclick = () => {
    byId("grammarEditor").hidden = false;
    input.focus();
  };
  byId("restore").onclick = () => {
    input.value = original;
    clearRequestError();
    message("Восстановлено действующее определение языка.");
  };
  byId("validate").onclick = () => task(() => {
    objectInput("definition", "Данные определения");
    return "Синтаксис JSON корректен. Совместимость с правилами проверяется при применении.";
  });
  byId("publish").onclick = () => task(async () => {
    const definition = objectInput("definition", "Данные определения");
    const { grammar: saved } = await api("/api/grammar", "PUT", { definition });
    show(definition, saved.version);
    return "Новые правила языка действуют. Версия языка обновлена.";
  });
}

async function editor() {
  const { scripts } = await api("/api/scripts");
  const choice = byId("choice");
  const input = byId("context");
  const option = rule => new Option(rule.title + (rule.isActive ? "" : " (выключено)"), rule.id);
  choice.add(new Option("Новое правило", ""));
  scripts.forEach(rule => choice.add(option(rule)));
  const query = new URLSearchParams(location.search);
  choice.value = query.has("new") ? "" : query.get("script") ?? scripts[0]?.id ?? "";
  if (choice.selectedIndex < 0) choice.value = "";

  let current;
  function clearOutput() {
    byId("result").classList.remove("error");
    byId("result").textContent = "—";
    byId("metrics").textContent = "Выполните правило, чтобы увидеть сведения о проверке.";
    byId("executionError").hidden = true;
    byId("executionError").textContent = "";
    byId("astTrees").hidden = true;
  }

  function selectRule({ keepContext = false } = {}) {
    current = scripts.find(rule => String(rule.id) === choice.value);
    byId("title").value = current?.title ?? "";
    byId("code").value = current?.code ?? "";
    byId("active").checked = current?.isActive ?? true;
    if (!keepContext) {
      input.value = "{}";
      byId("sampleHint").textContent = "";
    }
    byId("executionDetails").open = false;
    clearOutput();
  }

  function ruleChanged() {
    return current && (current.code !== byId("code").value ||
      current.title !== byId("title").value || current.isActive !== byId("active").checked);
  }

  syncControls = () => {
    for (const id of ["choice", "title", "code", "context", "active", "save"]) byId(id).disabled = false;
    const dirty = ruleChanged();
    const names = current?.requiredVariables || [];
    byId("run").disabled = byId("ast").disabled = !current?.isActive || Boolean(dirty);
    byId("sample").disabled = !current || Boolean(dirty);
    byId("info").hidden = current?.isActive !== false;
    byId("info").textContent = "Выключено";
    byId("variables").textContent = !current || dirty ?
      "Имена из выражения появятся после сохранения." :
      names.length ? "В выражении используются: " + names.join(", ") : "В выражении нет имён из данных.";
    byId("runHint").textContent = !current ? "Сначала сохраните выражение." :
      dirty ? "Изменения ещё не сохранены. Сохраните правило, чтобы выполнить новую версию." :
      !current.isActive ? "Включите правило в настройках и сохраните его, чтобы выполнить." : "";
  };

  selectRule();
  choice.onchange = () => {
    selectRule();
    syncControls();
    clearRequestError();
    message("");
    history.replaceState(null, "", current ? rulePage(current.id) : "/editor?new=1");
  };
  for (const id of ["title", "code", "active"]) byId(id).oninput = () => {
    clearOutput();
    syncControls();
    clearRequestError();
    message("");
  };
  input.oninput = () => {
    byId("sampleHint").textContent = "";
    clearOutput();
    clearRequestError();
    message("");
  };
  byId("sample").onclick = () => {
    input.value = json(Object.fromEntries(current.requiredVariables.map(name => [name, null])));
    clearOutput();
    clearRequestError();
    message("");
    byId("sampleHint").textContent = current.requiredVariables.length ?
      "Это пример структуры. Замените значения null своими данными." : "Этому правилу подходит пустой объект {}.";
  };
  byId("ruleForm").onsubmit = event => {
    event.preventDefault();
    task(async () => {
      const body = { title: byId("title").value.trim(), code: byId("code").value, isActive: byId("active").checked };
      if (!body.title || !body.code.trim()) throw new Error("Заполните название и выражение.");
      const { script } = current ? await api(ruleUrl(current.id), "PUT", body) : await api("/api/scripts", "POST", body);
      if (current) {
        scripts[scripts.indexOf(current)] = script;
        choice.selectedOptions[0].text = option(script).text;
      } else {
        scripts.push(script);
        choice.add(option(script));
      }
      choice.value = String(script.id);
      selectRule({ keepContext: true });
      history.replaceState(null, "", rulePage(script.id));
      return script.isActive ? "Правило сохранено. Изменения уже применяются." : "Правило сохранено в выключенном состоянии.";
    });
  };
  byId("run").onclick = () => task(async () => {
    clearOutput();
    try {
      const data = await api(ruleUrl(current.id) + "/execute", "POST", { context: objectInput("context", "Данные для проверки") });
      byId("result").textContent = json(data.result);
      byId("metrics").textContent = snapshot(data) + "\nВремя вычисления: " + data.executionTimeMs + " мс";
    } catch (error) {
      if (error.data?.scriptVersion != null) byId("metrics").textContent = snapshot(error.data);
      throw error;
    }
  }, { execution: true });
  byId("ast").onclick = () => task(async () => {
    byId("astTrees").hidden = true;
    const data = await api(ruleUrl(current.id) + "/ast");
    byId("astInfo").textContent = snapshot(data);
    byId("before").textContent = json(data.originalAst);
    byId("after").textContent = json(data.optimizedAst);
    byId("astTrees").hidden = false;
  });
  if (query.has("script") && !current && !query.has("new")) return "Запрошенное правило отсутствует в списке.";
}

function logRows(target, logs) {
  table(target, ["Время, мс", "Правило", "Результат", "Запись"], logs.map(row => {
    const details = element("details", "");
    details.append(
      element("summary", "Подробнее"),
      element("p", "Запись #" + row.id + "\n" + snapshot(row) + "\nВремя вычисления: " + (row.executionTimeMs ?? "—") + " мс (округлено)."),
      element("h3", "Данные для проверки"), element("pre", json(row.inputData)),
      element("h3", row.status === "error" ? "Ошибка" : "Результат")
    );
    if (row.status === "error") {
      details.append(element("p", row.errorCode === "MISSING_VARIABLE" ?
        "В данных не хватает значения для одного из имён." : "Не удалось вычислить выражение."));
      const diagnostics = element("details", "");
      diagnostics.append(element("summary", "Текст ошибки"), element("pre", [row.errorCode, row.errorMessage].filter(Boolean).join("\n")));
      details.append(diagnostics);
    } else {
      details.append(element("pre", json(row.result)));
    }
    return [
      String(row.executionTimeMs ?? "—"),
      link(row.script?.title ?? "Правило #" + row.scriptId, rulePage(row.scriptId)),
      row.status === "ok" ? element("code", preview(json(row.result), 35)) : row.status === "error" ? "Ошибка" : row.status,
      details
    ];
  }), "История пока пуста. Выполните активное правило, чтобы появилась запись.");
}

async function logsPage() {
  const refresh = async () => logRows(byId("history"), (await api("/api/logs")).logs);
  byId("refresh").onclick = () => task(refresh);
  syncControls = () => { byId("refresh").disabled = false; };
  await refresh();
}

const start = ({ scripts: registry, editor, grammar: grammarPage, logs: logsPage })[document.body.dataset.page];
if (start) task(start);
