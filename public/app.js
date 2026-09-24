const select = document.getElementById("scriptId");
const codeInput = document.getElementById("code");
const contextInput = document.getElementById("context");
const saveMsg = document.getElementById("saveMsg");
const runMsg = document.getElementById("runMsg");
const result = document.getElementById("result");

let scripts = [];

async function api(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "HTTP " + res.status);
  }
  return data;
}

function setMsg(el, text, ok) {
  el.textContent = text;
  el.className = "msg " + (ok ? "ok" : "err");
}

async function loadScripts() {
  try {
    const data = await api("/api/scripts", "GET");
    scripts = data.scripts;
    select.innerHTML = "";
    for (const s of scripts) {
      const opt = document.createElement("option");
      opt.value = String(s.id);
      opt.textContent = "#" + s.id + " " + s.title + " (v" + s.version + ")";
      select.appendChild(opt);
    }
    select.selectedIndex = scripts.length - 1;
    const requested = new URLSearchParams(location.search).get("script");
    if (requested) {
      const idx = scripts.findIndex((x) => x.id === Number(requested));
      if (idx >= 0) {
        select.selectedIndex = idx;
      }
    }
    onSelect();
  } catch (e) {
    setMsg(saveMsg, "Ошибка загрузки списка правил: " + e.message, false);
  }
}

function onSelect() {
  const s = scripts.find((x) => x.id === Number(select.value));
  if (s) {
    codeInput.value = s.code;
    result.textContent = "—";
    runMsg.textContent = "";
    setMsg(saveMsg, "Загружено правило #" + s.id + " v" + s.version, true);
  }
}

async function onSave() {
  const id = Number(select.value);
  try {
    const data = await api("/api/scripts/" + id, "PUT", { code: codeInput.value });
    const s = data.script;
    const idx = scripts.findIndex((x) => x.id === id);
    if (idx >= 0) {
      scripts[idx] = s;
    } else {
      scripts.push(s);
    }
    const opt = select.options[select.selectedIndex];
    opt.textContent = "#" + s.id + " " + s.title + " (v" + s.version + ")";
    setMsg(saveMsg, "Сохранено: версия " + s.version + " — правило обновлено на лету (hot reload)", true);
  } catch (e) {
    setMsg(saveMsg, "Ошибка сохранения: " + e.message, false);
  }
}

async function onRun() {
  const id = Number(select.value);
  let ctx;
  try {
    ctx = JSON.parse(contextInput.value);
  } catch (e) {
    setMsg(runMsg, "Невалидный JSON-контекст: " + e.message, false);
    return;
  }
  try {
    const t0 = performance.now();
    const data = await api("/api/scripts/" + id + "/execute", "POST", { context: ctx });
    const roundTrip = performance.now() - t0;
    result.textContent = JSON.stringify(data.result, null, 2);
    setMsg(
      runMsg,
      "Результат: " + JSON.stringify(data.result) +
        " · исполнение: " + data.executionTimeMs + " мс" +
        " · HTTP-запрос: " + roundTrip.toFixed(2) + " мс",
      true,
    );
  } catch (e) {
    setMsg(runMsg, "Ошибка выполнения: " + e.message, false);
  }
}

document.getElementById("saveBtn").addEventListener("click", onSave);
document.getElementById("runBtn").addEventListener("click", onRun);
select.addEventListener("change", onSelect);

loadScripts();