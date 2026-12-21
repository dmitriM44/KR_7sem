const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");

const { PrismaClient } = require("@prisma/client");

async function main() {
  const target = new URL(process.env.DATABASE_URL);
  if (!target.pathname.startsWith("/dsl_demo_")) throw new Error("Требуется отдельная БД dsl_demo_*");
  const db = new PrismaClient();
  let server;
  let base;
  async function start() {
    server = spawn(process.execPath, ["dist/index.js"], {
      env: { ...process.env, PORT: "0" }, stdio: ["ignore", "pipe", "pipe"],
    });
    base = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Таймаут запуска")), 15000);
      server.once("exit", () => { clearTimeout(timeout); reject(new Error("Сервер остановился")); });
      server.stdout.on("data", chunk => {
        const match = String(chunk).match(/http:\/\/localhost:\d+/);
        if (match) { clearTimeout(timeout); resolve(match[0]); }
      });
    });
  }
  async function stop() {
    if (server && server.exitCode === null && !server.killed) {
      const closed = new Promise(resolve => server.once("exit", resolve));
      server.kill();
      await closed;
    }
  }
  async function request(method, path, body, status = 200) {
    const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    if (process.argv.includes("--demo")) console.log(JSON.stringify({ method, path, body, status: res.status, data }));
    assert.equal(res.status, status, JSON.stringify(data));
    return data;
  }
  try {
    await start();
    if (process.argv.includes("--demo")) {
      await demo(request);
      return;
    }
    assert.equal((await request("GET", "/health")).status, "ok");
    for (const page of ["/", "/editor", "/scripts", "/grammar", "/logs", "/app.js"]) {
      assert.equal((await fetch(base + page)).status, 200);
    }
    assert.equal((await request("GET", "/api/scripts")).scripts.length, 3);
    const g = "/api/grammar";
    const definition = (await request("GET", g)).grammar.definition;
    const { script } = await request("POST", "/api/scripts", { title: "Проверка", code: "1 + 2 * x" }, 201);
    const path = "/api/scripts/" + script.id;
    const run = () => request("POST", path + "/execute", { context: { x: 3 } });
    assert.equal((await run()).result, 7);
    await request("PUT", path, { code: "1 +" }, 400);
    const preserved = await run();
    assert.deepEqual([preserved.result, preserved.scriptVersion, preserved.grammarVersion], [7, 1, 1]);
    assert.equal((await request("PUT", path, { code: script.code })).script.version, 1);
    const incompatible = { ...definition, literals: { ...definition.literals, number: false } };
    await request("PUT", g, { definition: incompatible }, 409);
    await request("PUT", g, { definition: {} }, 400);
    assert.equal((await run()).grammarVersion, 1);
    const reordered = structuredClone(definition);
    const levels = reordered.precedence;
    [levels[4], levels[5]] = [levels[5], levels[4]];
    const operations = [run(), request("PUT", g, { definition: reordered }), request("PUT", path, { code: "2 + 2 * x" }), run()];
    const [before, , , during] = await Promise.all(operations);
    for (const snapshot of [before, during]) {
      const left = snapshot.scriptVersion;
      assert.equal(snapshot.result, snapshot.grammarVersion === 1 ? left + 6 : (left + 2) * 3);
    }
    const after = await run();
    assert.deepEqual([after.result, after.scriptVersion, after.grammarVersion], [12, 2, 2]);
    const ast = await request("GET", path + "/ast");
    assert.ok(ast.nodesAfter < ast.nodesBefore);
    await request("POST", path + "/execute", { context: null }, 400);
    const missing = await request("POST", path + "/execute", {}, 400);
    assert.equal(missing.details.variable, "x");
    const logs = (await request("GET", "/api/logs")).logs.filter(l => l.scriptId === script.id);
    assert.equal(logs[0].errorCode, "MISSING_VARIABLE");
    for (const [row, response] of [[logs[0], missing], [logs[1], after]]) {
      for (const key of ["scriptVersion","grammarVersion","nodesBefore","nodesAfter"]) assert.equal(row[key], response[key]);
    }
    await stop();
    await start();
    assert.equal((await run()).result, 12);
    assert.deepEqual(await request("GET", path + "/ast"), ast);
    await request("PUT", path, { isActive: false });
    await request("POST", path + "/reload", {});
    await request("POST", path + "/execute", {}, 409);
    await stop();
    await start();
    await request("POST", path + "/execute", {}, 409);
    await request("PUT", path, { isActive: true });
    assert.equal((await run()).result, 12);
    await request("POST", "/api/scripts/invalid/execute", {}, 400);
    await request("POST", "/api/scripts/2147483647/execute", {}, 404);
    for (const patch of [{ title: "" }, { code: 12 }, { isActive: "false" }]) {
      await request("PUT", path, patch, 400);
    }
    assert.equal((await request("PUT", path, { code: "1".repeat(10001) }, 400)).code, "DSL_COMPILATION_LIMIT");
    await request("PUT", path, { code: "1".repeat(70000) }, 413);
    for (const [code, expected] of [["null", null], ["0 / 0", null], ["1 / 0", null], ["0 / (0 - 1)", 0]]) {
      const created = await request("POST", "/api/scripts", { title: code, code }, 201);
      const output = await request("POST", "/api/scripts/" + created.script.id + "/execute", {});
      assert.equal(output.result, expected);
      const [entry] = await db.$queryRaw`SELECT result::text AS value FROM execution_logs WHERE script_id = ${created.script.id}`;
      assert.equal(entry.value, JSON.stringify(expected));
    }
    // Force rejected database writes on this disposable database.
    await db.$executeRawUnsafe('CREATE UNIQUE INDEX check_title ON dsl_scripts(title)');
    await request("PUT", path, { title: "Порог суммы заказа", code: "99" }, 500);
    assert.equal((await run()).result, 12);
    await db.$executeRawUnsafe('CREATE UNIQUE INDEX check_active ON grammar_versions(is_active)');
    await request("PUT", g, { definition }, 500);
    assert.equal((await request("GET", g)).grammar.version, 2);
    await stop();
    await start();
    assert.deepEqual(await request("GET", path + "/ast"), ast);
    console.log("Backend HTTP, PostgreSQL, concurrency, rollback and restart checks passed");
  } finally { await stop(); await db.$disconnect(); }
}
async function demo(request) {
  assert.deepEqual((await request("GET", "/api/scripts")).scripts, []);
  const { script } = await request("POST", "/api/scripts", { title: "Порог", code: "x > (2 * 5)" }, 201);
  const path = "/api/scripts/" + script.id;
  const history = [];
  async function checkRun(id, context, expected) {
    const response = await request("POST", "/api/scripts/" + id + "/execute", { context });
    const { result, scriptVersion, grammarVersion, nodesBefore, nodesAfter } = response;
    assert.deepEqual([result, scriptVersion, grammarVersion, nodesBefore, nodesAfter], expected);
    history.push({ scriptId: id, inputData: context, result, scriptVersion, grammarVersion, nodesBefore, nodesAfter });
  }
  await checkRun(script.id, { x: 12 }, [true, 1, 1, 5, 3]);
  const ast = await request("GET", path + "/ast");
  assert.deepEqual(ast.optimizedAst.right, { type: "Literal", value: 10 });
  await request("PUT", path, { code: "x > (3 * 5)" });
  await checkRun(script.id, { x: 12 }, [false, 2, 1, 5, 3]);
  const { script: arithmetic } = await request("POST", "/api/scripts", { title: "Приоритет", code: "1 + 2 * 3" }, 201);
  await checkRun(arithmetic.id, {}, [7, 1, 1, 5, 1]);
  const { grammar } = await request("GET", "/api/grammar");
  const definition = grammar.definition;
  [definition.precedence[4], definition.precedence[5]] = [definition.precedence[5], definition.precedence[4]];
  await request("PUT", "/api/grammar", { definition });
  await checkRun(arithmetic.id, {}, [9, 1, 2, 5, 1]);
  definition.precedence[4].operators = ["/", "%"];
  const conflict = await request("PUT", "/api/grammar", { definition }, 409);
  assert.equal(conflict.rolledBackTo, 2);
  assert.deepEqual(conflict.incompatible.map(row => row.id).sort((a,b) => a-b), [script.id, arithmetic.id]);
  await checkRun(arithmetic.id, {}, [9, 1, 2, 5, 1]);
  await request("POST", path + "/execute", { context: [] }, 400);
  const { logs } = await request("GET", "/api/logs");
  assert.equal(logs.length, history.length);
  history.reverse().forEach((expected, i) => {
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(logs[i][key], value);
    assert.equal(logs[i].status, "ok");
  });
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
