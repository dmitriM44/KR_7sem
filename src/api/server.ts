import express, { Express, Request, Response, ErrorRequestHandler } from "express";
import path from "node:path";
import { DslScript, Prisma } from "@prisma/client";
import { ping } from "../core";
import { compile, CompiledScript, execute, scriptCache } from "../core/cache";
import { assertValidGrammar, createTableDrivenParser, getCurrentGrammar, getCurrentGrammarVersion, publishGrammar } from "../core/grammar";
import { CompilationLimitError, isMissingVariableError } from "../core/errors";
import { prisma } from "../db/prisma";

export const PORT = Number(process.env.PORT ?? 3000);

class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly fields: Record<string, unknown> = {}) { super(message); }
}
function message(error: unknown) { return error instanceof Error ? error.message : String(error); }

let pending = Promise.resolve();
let recoveryRequired = false;

async function confirmWrite<T>(write: PromiseLike<T>): Promise<T> {
  try { return await write; }
  catch (error) {
    // These server rejections confirm that the statement/transaction rolled back.
    const rejected = error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2000", "P2002", "P2003", "P2004", "P2025", "P2034"].includes(error.code);
    if (!rejected) {
      recoveryRequired = true;
      console.error("Не удалось подтвердить запись. Для восстановления снимков перезапустите сервер.");
    }
    throw error;
  }
}

function ensureReady() {
  if (recoveryRequired) throw new ApiError(503, "Требуется перезапуск для сверки состояния с БД");
}
function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const result = pending.then(operation);
  pending = result.then(() => undefined, () => undefined);
  return result;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function prepare(code: string) {
  try { return compile(code); }
  catch (e) {
    throw new ApiError(400, message(e), { code: e instanceof CompilationLimitError ? e.code : "INVALID_DSL" });
  }
}
function fields(body: Record<string, unknown>, creating: boolean) {
  const { title, code, isActive } = body;
  if ((creating || title !== undefined) && (typeof title !== "string" || !title.trim()))
    throw new ApiError(400, "title должен быть непустой строкой");
  if ((creating || code !== undefined) && typeof code !== "string") throw new ApiError(400, "code должен быть строкой");
  if (typeof code === "string" && code.length > 10000)
    throw new ApiError(400, "Максимальная длина code — 10000 символов", { code: "DSL_COMPILATION_LIMIT" });
  if (isActive !== undefined && typeof isActive !== "boolean") throw new ApiError(400, "isActive должен быть boolean");
  if (title === undefined && code === undefined && isActive === undefined) throw new ApiError(400, "Укажите title, code или isActive");
  return { title: title as string | undefined, code: code as string | undefined, isActive: isActive as boolean | undefined };
}
function scriptJson(row: DslScript, prepared = scriptCache.get(row.id)?.requiredVariables) {
  let requiredVariables = prepared;
  if (!requiredVariables) {
    try { requiredVariables = compile(row.code).requiredVariables; }
    catch { requiredVariables = []; } // An inactive rule may use a previous grammar.
  }
  const { id, title, code, version, isActive } = row;
  return { id, title, code, version, isActive, requiredVariables };
}
async function findRule(id: number) {
  const row = await prisma.dslScript.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "Правило не найдено");
  return row;
}
async function activeRule(id: number) {
  const snapshot = scriptCache.get(id);
  if (snapshot) return snapshot;
  const row = await findRule(id);
  if (!row.isActive) throw new ApiError(409, "Правило неактивно");
  const published = scriptCache.get(id);
  if (published) return published;
  throw new ApiError(503, "Активное правило ещё не опубликовано");
}

type Handler = (req: Request, res: Response) => Promise<void>;
function route(handler: Handler, queue = false): express.RequestHandler {
  return (req, res, next) => {
    const task = async () => { ensureReady(); await handler(req, res); };
    (queue ? serialized(task) : task()).catch(next);
  };
}

export function createApp(): Express {
  const app = express();
  app.use(express.json({ limit: "64kb" }));
  app.use("/api", (req, res, next) => {
    const hasBody = req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"]) > 0;
    if (["PUT", "POST"].includes(req.method) && (!object(req.body) || (hasBody && !req.is("application/json")))) {
      res.status(400).json({ ok: false, error: "Ожидается JSON-объект" });
    } else next();
  });
  app.param("id", (_req, res, next, value: string) => {
    if (!/^[1-9]\d*$/.test(value) || Number(value) > 2147483647)
      res.status(400).json({ ok: false, error: "id должен быть положительным целым числом PostgreSQL Int" });
    else next();
  });
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/ping", (_req, res) => res.json(ping()));
  app.get("/api/logs", route(async (_req, res) => {
    const logs = await prisma.executionLog.findMany({ orderBy: { id: "desc" }, take: 100,
      include: { script: { select: { id: true, title: true, version: true } } } });
    res.json({ ok: true, logs });
  }));
  app.get("/api/scripts", route(async (_req, res) => {
    const rows = await prisma.dslScript.findMany({ orderBy: { id: "asc" } });
    res.json({ ok: true, scripts: rows.map(row => scriptJson(row)) });
  }, true));
  app.post("/api/scripts", route(async (req, res) => {
    const data = fields(req.body, true);
    const code = data.code!;
    const prepared = prepare(code);
    const row = await confirmWrite(prisma.dslScript.create({ data: { title: data.title!, code, isActive: data.isActive } }));
    scriptCache.publish(row, prepared);
    res.status(201).json({ ok: true, script: scriptJson(row, prepared.requiredVariables) });
  }, true));
  app.put("/api/scripts/:id", route(async (req, res) => {
    const patch = fields(req.body, false);
    const id = Number(req.params.id);
    const old = await findRule(id);
    const active = patch.isActive ?? old.isActive;
    const prepared = active || patch.code !== undefined ? prepare(patch.code ?? old.code) : undefined;
    const changed = patch.code !== undefined && patch.code !== old.code;
    const row = await confirmWrite(prisma.dslScript.update({ where: { id }, data: { ...patch, version: changed ? { increment: 1 } : undefined } }));
    scriptCache.publish(row, prepared);
    res.json({ ok: true, script: scriptJson(row, prepared?.requiredVariables) });
  }, true));
  app.post("/api/scripts/:id/reload", route(async (req, res) => {
    const row = await findRule(Number(req.params.id));
    const prepared = row.isActive ? prepare(row.code) : undefined;
    scriptCache.publish(row, prepared);
    res.json({ ok: true, id: row.id, version: row.version, isActive: row.isActive, grammarVersion: prepared?.grammarVersion ?? null });
  }, true));

  app.get("/api/scripts/:id/ast", route(async (req, res) => {
    const { originalAst, ast, version: scriptVersion, grammarVersion, nodesBefore, nodesAfter } = await activeRule(Number(req.params.id));
    res.json({ ok: true, originalAst, optimizedAst: ast, scriptVersion, grammarVersion, nodesBefore, nodesAfter });
  }));
  app.post("/api/scripts/:id/execute", route(async (req, res) => {
    const context = req.body.context === undefined ? {} : req.body.context;
    if (!object(context)) throw new ApiError(400, "context должен быть JSON-объектом");
    const script = await activeRule(Number(req.params.id));
    const { nodesBefore, nodesAfter, grammarVersion, version: scriptVersion } = script;
    const metadata = { scriptVersion, grammarVersion, nodesBefore, nodesAfter };
    const start = process.hrtime.bigint();
    const elapsed = () => Number(process.hrtime.bigint() - start) / 1e6;
    const log = { ...metadata, scriptId: script.id, inputData: context as Prisma.InputJsonObject };
    let result;
    try { result = execute(script, context); }
    catch (error) {
      const missing = isMissingVariableError(error);
      const code = missing ? error.code : "EXECUTION_ERROR";
      await prisma.executionLog.create({ data: { ...log, executionTimeMs: Math.round(elapsed()), result: Prisma.DbNull,
        status: "error", errorCode: code, errorMessage: message(error) } });
      const details = missing ? { variable: error.variable, required: error.required, provided: error.provided,
        suggestions: error.required.filter(v => v !== error.variable && !Object.hasOwn(context, v)) } : undefined;
      throw new ApiError(400, message(error), { ...metadata, code, details });
    }
    const ms = elapsed();
    result = JSON.parse(JSON.stringify(result));
    await prisma.executionLog.create({ data: { ...log, executionTimeMs: Math.round(ms), result: result ?? Prisma.JsonNull, status: "ok" } });
    res.json({ ok: true, ...metadata, result, executionTimeMs: Math.round(ms * 1000) / 1000 });
  }));
  app.get("/api/grammar", (_req, res) => {
    ensureReady();
    res.json({ ok: true, grammar: { version: getCurrentGrammarVersion(), definition: getCurrentGrammar() } });
  });
  app.put("/api/grammar", route(async (req, res) => {
    const previous = getCurrentGrammarVersion();
    let definition;
    let parser;
    try {
      definition = assertValidGrammar(req.body.definition);
      parser = createTableDrivenParser(definition);
    } catch (e) { throw new ApiError(400, message(e), { rolledBackTo: previous }); }
    const max = await prisma.grammarVersion.aggregate({ _max: { version: true } });
    const version = Math.max(previous, max._max.version ?? 0) + 1;
    const next = new Map<number, CompiledScript>();
    const incompatible = [];
    for (const row of await prisma.dslScript.findMany({ where: { isActive: true } })) {
      try { next.set(row.id, { ...compile(row.code, parser, version), id: row.id, version: row.version }); }
      catch (e) { incompatible.push({ id: row.id, title: row.title, error: message(e) }); }
    }
    if (incompatible.length) throw new ApiError(409, "Грамматика несовместима с активными правилами", { incompatible, rolledBackTo: previous });
    const [, created] = await confirmWrite(prisma.$transaction([
      prisma.grammarVersion.updateMany({ where: { isActive: true }, data: { isActive: false } }),
      prisma.grammarVersion.create({ data: { version, definition: req.body.definition, isActive: true } }),
    ]));
    publishGrammar(definition, parser, version);
    scriptCache.replace(next);
    res.json({ ok: true, grammar: { id: created.id, version } });
  }, true));

  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof ApiError) res.status(error.status).json({ ok: false, error: error.message, ...error.fields });
    else if (error.type === "entity.too.large") res.status(413).json({ ok: false, error: "Тело запроса превышает 64 КиБ" });
    else if (error.type === "entity.parse.failed") res.status(400).json({ ok: false, error: "Некорректный JSON" });
    else res.status(500).json({ ok: false, error: "Ошибка сервера при обработке запроса" });
  };
  app.use(errors);
  const publicDir = path.resolve(__dirname, "../../public");
  for (const page of ["scripts", "editor", "grammar", "logs"]) app.get("/" + page, (_req, res) => res.sendFile(path.join(publicDir, page + ".html")));
  app.use(express.static(publicDir));
  return app;
}
