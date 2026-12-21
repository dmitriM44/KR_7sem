// Run through capture.py against its isolated PostgreSQL database.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

const [base, mode] = process.argv.slice(2);
const url = (route) => base + route;
const write = (page, selector, method) => Promise.all([
  page.waitForResponse(response => response.request().method() === method && new URL(response.url()).pathname.startsWith("/api/")),
  page.locator(selector).click(),
]).then(([response]) => response);
const checkStatus = async (response, status) => {
  assert.equal(response.status(), status, await response.text());
  return response.json();
};

async function createRule(page, title, expression) {
  await page.goto(url("/editor?new=1"));
  await page.locator("#title").fill(title);
  await page.locator("#code").fill(expression);
  const { script } = await checkStatus(await write(page, "#save", "POST"), 201);
  await page.waitForFunction(id => document.querySelector("#choice").value === String(id), script.id);
  return script.id;
}

async function execute(page, expected, status = 200) {
  const data = await checkStatus(await write(page, "#run", "POST"), status);
  if (status === 200) {
    assert.equal(data.result, expected);
    await page.waitForFunction(result => document.querySelector("#result").textContent.includes(result), String(expected));
  }
  return data;
}

async function assertWidth(page, width) {
  await page.setViewportSize({ width, height: 950 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function verifyRestart(page) {
  const { scripts } = await checkStatus(await page.request.get(url("/api/scripts")), 200);
  const priority = scripts.find(rule => rule.title === "Приоритет");
  const { grammar } = await checkStatus(await page.request.get(url("/api/grammar")), 200);
  const { logs } = await checkStatus(await page.request.get(url("/api/logs")), 200);
  assert.equal(grammar.version, 2);
  assert.ok(logs.some(log => log.scriptId === priority.id && log.result === 9 && log.grammarVersion === 2));
  await page.goto(url("/editor?script=" + priority.id));
  await page.locator("#run").waitFor();
  await page.waitForFunction(() => !document.querySelector("#run").disabled);
  assert.equal((await execute(page, 9)).grammarVersion, 2);
  console.log("Edge: persisted grammar, rule and execution log verified after server restart");
}

async function capture(page) {
  const shot = async name => {
    if (mode === "capture") await page.screenshot({ path: path.join(__dirname, name + ".png"), fullPage: true });
  };
  const initial = await checkStatus(await page.request.get(url("/api/scripts")), 200);
  assert.deepEqual(initial.scripts, []);
  await page.goto(url("/"));
  await page.getByRole("link", { name: "Открыть правила" }).click();
  await page.getByRole("link", { name: "Создать правило" }).click();
  assert.equal(new URL(page.url()).search, "?new=1");
  const threshold = await createRule(page, "Порог", "x > (2 * 5)");
  const context = page.locator("#context");
  assert.equal((await context.inputValue()).trim(), "{}");
  assert.equal((await execute(page, undefined, 400)).code, "MISSING_VARIABLE");
  await page.getByText(/В данных нет значения/).first().waitFor();
  await context.fill('{"x":12}');
  let result = await execute(page, true);
  assert.deepEqual([result.scriptVersion, result.grammarVersion, result.nodesBefore, result.nodesAfter], [1, 1, 5, 3]);
  assert.equal(await page.locator("#executionDetails").getAttribute("open"), null);
  assert.equal(await page.locator("#astTrees").isVisible(), false);
  await assertWidth(page, 1440);
  await shot("editor");
  await page.locator("#executionDetails > summary").click();
  if (mode === "capture") {
    await page.locator("#executionDetails").screenshot({ path: path.join(__dirname, "editor_details.png") });
  }
  const astResponse = page.waitForResponse(response => response.url().endsWith("/api/scripts/" + threshold + "/ast"));
  await page.locator("#ast").click();
  const ast = await checkStatus(await astResponse, 200);
  assert.equal(ast.originalAst.right.operator, "*");
  assert.equal(ast.optimizedAst.right.value, 10);
  await page.locator("#astTrees").waitFor();
  await page.locator("#code").fill("x > (3 * 5)");
  assert.ok(await page.locator("#run").isDisabled());
  assert.match(await page.locator("#runHint").innerText(), /не сохранен/);
  await checkStatus(await write(page, "#save", "PUT"), 200);
  assert.match(await context.inputValue(), /12/);
  assert.equal((await execute(page, false)).scriptVersion, 2);

  await page.locator("#settings > summary").click();
  await page.locator("#active").uncheck();
  await checkStatus(await write(page, "#save", "PUT"), 200);
  assert.ok(await page.locator("#run").isDisabled());
  await page.locator("#active").check();
  await checkStatus(await write(page, "#save", "PUT"), 200);
  await execute(page, false);

  const literalTitle = "<b>Сумма заказа</b>";
  const order = await createRule(page, literalTitle, "order_total > 5000");
  await page.goto(url("/scripts"));
  await page.getByText(literalTitle, { exact: true }).waitFor();
  assert.equal(await page.locator("b").filter({ hasText: /^Сумма заказа$/ }).count(), 0);
  await page.goto(url("/editor?script=" + order));
  await page.waitForFunction(id => document.querySelector("#choice").value === String(id), order);
  assert.equal((await context.inputValue()).trim(), "{}");
  await page.locator("#sample").click();
  assert.ok(Object.hasOwn(JSON.parse(await context.inputValue()), "order_total"));

  const priority = await createRule(page, "Приоритет", "1 + 2 * 3");
  const original = await execute(page, 7);
  await page.goto(url("/grammar"));
  await page.waitForFunction(() => document.body.textContent.includes("precedence") || document.querySelector("table")?.rows.length > 1);
  assert.equal(await page.locator("#jsonDetails").getAttribute("open"), null);
  await shot("grammar");
  await page.locator("#editDefinition").click();
  const definition = page.locator("#definition");
  const grammar = JSON.parse(await definition.inputValue());
  const levels = grammar.precedence;
  [levels[4], levels[5]] = [levels[5], levels[4]];
  await definition.fill(JSON.stringify(grammar, null, 2));
  await page.locator("#validate").click();
  const applied = await checkStatus(await write(page, "#publish", "PUT"), 200);
  assert.equal(applied.grammar.version, 2);
  if (!await definition.isVisible()) await page.locator("#editDefinition").click();
  levels[4].operators = levels[4].operators.filter(operator => operator !== "*");
  await definition.fill(JSON.stringify(grammar, null, 2));
  const rejected = await checkStatus(await write(page, "#publish", "PUT"), 409);
  assert.equal(rejected.rolledBackTo, 2);
  await page.getByText(/Новая грамматика не применена/).first().waitFor();
  await page.locator("#restore").click();
  assert.ok(JSON.parse(await definition.inputValue()).precedence[4].operators.includes("*"));

  await page.goto(url("/editor?script=" + priority));
  await page.waitForFunction(id => document.querySelector("#choice").value === String(id), priority);
  result = await execute(page, 9);
  assert.equal(result.scriptVersion, original.scriptVersion);
  assert.equal(result.grammarVersion, 2);
  await page.goto(url("/logs"));
  const latest = page.locator("#history details").first();
  await latest.locator("summary").click();
  assert.match(await latest.innerText(), /(?:грамматик[аи]|язык)[^\n]*2/i);
  assert.match(await latest.innerText(), /округл/i);
  await shot("logs");
  for (const route of ["/", "/scripts", "/editor?script=" + threshold, "/grammar", "/logs"]) {
    await page.goto(url(route));
    await assertWidth(page, 390);
  }
  await page.goto(url("/editor?script=" + threshold));
  await page.locator("#executionDetails > summary").focus();
  assert.ok(await page.evaluate(() => document.activeElement.matches(":focus-visible")));
  await page.keyboard.press("Enter");
  assert.notEqual(await page.locator("#executionDetails").getAttribute("open"), null);
  console.log("Edge: empty database, editor, AST, activity, explicit example, grammar, conflict, history, mobile and keyboard verified");
}

(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", entry => {
      if (entry.type() === "error" && !/Failed to load resource.*(?:400|409)/.test(entry.text())) {
        errors.push(entry.location().url + " " + entry.text());
      }
    });
    if (mode === "restart") await verifyRestart(page);
    else await capture(page);
    assert.deepEqual(errors, [], "Unexpected browser errors");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
