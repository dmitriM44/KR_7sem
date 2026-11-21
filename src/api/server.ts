import express, { Express, Request, Response } from "express";
import path from "node:path";

import { PingResult, ping } from "../core";
import { scriptCache } from "../core/cache";
import { optimize } from "../core/optimizer";
import { createParserFromDefinition, getCurrentGrammarVersion, parse, setCurrentGrammar } from "../core/grammar";
import { collectVariables } from "../core/astUtils";
import { isMissingVariableError } from "../core/errors";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";

interface CreateScriptBody {
  title: string;
  code: string;
  isActive?: boolean;
}

interface UpdateScriptBody {
  title?: string;
  code?: string;
  isActive?: boolean;
}

const PORT = Number(process.env.PORT ?? 3000);

export function createApp(): Express {
  const app = express();
  app.use(express.json({ limit: "64kb" }));

  app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
  });

  app.get("/api/ping", (_req: Request, res: Response) => {
    res.json(ping() satisfies PingResult);
  });

  app.get("/api/logs", async (_req: Request, res: Response) => {
    try {
      const logs = await prisma.executionLog.findMany({
        orderBy: { id: "desc" },
        take: 100,
        include: { script: { select: { id: true, title: true, version: true } } },
      });
      res.json({ ok: true, logs });
    } catch (error) {
      res.status(500).json({ ok: false, error: errorMessage(error) });
    }
  });

  app.get("/api/scripts", async (_req: Request, res: Response) => {
    try {
      const scripts = await prisma.dslScript.findMany({ orderBy: { id: "asc" } });
      res.json({ ok: true, scripts: scripts.map(toScriptJson) });
    } catch (error) {
      res.status(500).json({ ok: false, error: errorMessage(error) });
    }
  });

  app.post("/api/scripts", async (req: Request, res: Response) => {
    try {
      const { title, code, isActive = true } = req.body as CreateScriptBody;
      if (typeof title !== "string" || typeof code !== "string") {
        res.status(400).json({ ok: false, error: "Поля title и code обязательны и должны быть строками" });
        return;
      }
      if (code.length > 10_000) {
        res.status(400).json({ ok: false, error: "Код правила слишком большой (макс. 10000 символов)" });
        return;
      }
      compileCode(code);

      const script = await prisma.dslScript.create({
        data: { title, code, isActive },
      });
      await scriptCache.reloadScript(script.id);

      res.status(201).json({ ok: true, script: toScriptJson(script) });
    } catch (error) {
      res.status(400).json({ ok: false, error: errorMessage(error) });
    }
  });

  app.put("/api/scripts/:id", async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const { title, code, isActive } = req.body as UpdateScriptBody;

      const data: Record<string, unknown> = {};
      if (title !== undefined) data.title = title;
      if (isActive !== undefined) data.isActive = isActive;
      if (code !== undefined) {
        compileCode(code);
        data.code = code;
        data.version = { increment: 1 };
      }

      const script = await prisma.dslScript.update({ where: { id }, data });
      await scriptCache.reloadScript(id);

      res.json({ ok: true, script: toScriptJson(script) });
    } catch (error) {
      res.status(404).json({ ok: false, error: errorMessage(error) });
    }
  });

  app.post("/api/scripts/:id/execute", async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const rawContext = req.body?.context ?? {};
    if (typeof rawContext !== "object" || rawContext === null || Array.isArray(rawContext)) {
      res.status(400).json({ ok: false, error: "context должен быть JSON-объектом" });
      return;
    }
    const context = rawContext as Record<string, any>;
    const compiled = scriptCache.get(id);
    const grammarVersion = getCurrentGrammarVersion();
    const start = process.hrtime.bigint();

    try {
      const execution = await scriptCache.evaluate(id, context);
      const executionTimeMs = Number(process.hrtime.bigint() - start) / 1_000_000;

      await prisma.executionLog.create({
        data: {
          scriptId: id,
          scriptVersion: compiled?.version ?? null,
          grammarVersion,
          inputData: context,
          result: execution.result,
          executionTimeMs: Math.round(executionTimeMs),
          nodesBefore: execution.nodesBefore,
          nodesAfter: execution.nodesAfter,
          status: "ok",
        },
      });

      res.json({
        ok: true,
        result: execution.result,
        executionTimeMs: Math.round(executionTimeMs * 1000) / 1000,
        nodesBefore: execution.nodesBefore,
        nodesAfter: execution.nodesAfter,
        grammarVersion,
      });
    } catch (error) {
      const executionTimeMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      const code = isMissingVariableError(error) ? error.code : "EXECUTION_ERROR";
      await prisma.executionLog.create({
        data: {
          scriptId: id,
          scriptVersion: compiled?.version ?? null,
          grammarVersion,
          inputData: context,
          result: Prisma.DbNull,
          executionTimeMs: Math.round(executionTimeMs),
          nodesBefore: compiled?.nodesBefore ?? null,
          nodesAfter: compiled?.nodesAfter ?? null,
          status: "error",
          errorMessage: errorMessage(error),
          errorCode: code,
        },
      }).catch(() => undefined);

      if (isMissingVariableError(error)) {
        const providedSet = new Set(error.provided);
        const suggestions = error.required.filter((v) => v !== error.variable && !providedSet.has(v));
        res.status(400).json({
          ok: false,
          error: error.message,
          code: error.code,
          details: {
            variable: error.variable,
            required: error.required,
            provided: error.provided,
            suggestions,
          },
        });
        return;
      }
      res.status(400).json({ ok: false, error: errorMessage(error), code: "EXECUTION_ERROR" });
    }
  });

  app.post("/api/scripts/:id/reload", async (req: Request, res: Response) => {
    try {
      const compiled = await scriptCache.reloadScript(req.params.id);
      res.json({ ok: true, id: compiled.id, version: compiled.version });
    } catch (error) {
      res.status(404).json({ ok: false, error: errorMessage(error) });
    }
  });

  app.put("/api/grammar", async (req: Request, res: Response) => {
    const previous = await prisma.grammarVersion.findFirst({
      where: { isActive: true },
      orderBy: { version: "desc" },
    });
    try {
      const definition = req.body?.definition;
      if (!definition) {
        res.status(400).json({ ok: false, error: "Field 'definition' is required" });
        return;
      }

      // Validate definition and build a parser (dry run) before touching state.
      const newParser = createParserFromDefinition(definition);

      // Compatibility check: all active rules must remain parseable.
      // Cache of already compiled rules is intentionally NOT modified.
      const activeScripts = await prisma.dslScript.findMany({ where: { isActive: true } });
      const incompatible: Array<{ id: number; title: string; error: string }> = [];
      for (const script of activeScripts) {
        try {
          newParser(script.code);
        } catch (e) {
          incompatible.push({ id: script.id, title: script.title, error: errorMessage(e) });
        }
      }

      if (incompatible.length > 0) {
        const msg = `Grammar incompatible with ${incompatible.length} active rule(s); rolled back to previous version`;
        console.error("[grammar] rollback:", msg, JSON.stringify(incompatible));
        res.status(409).json({
          ok: false,
          error: msg,
          rolledBackTo: previous?.version ?? null,
          incompatible,
        });
        return;
      }

      const nextVersion = (previous?.version ?? 0) + 1;
      const created = await prisma.$transaction(async (tx) => {
        await tx.grammarVersion.updateMany({ where: { isActive: true }, data: { isActive: false } });
        return tx.grammarVersion.create({
          data: { definition, version: nextVersion, isActive: true },
        });
      });

      setCurrentGrammar(definition, created.version);
      res.json({ ok: true, grammar: { id: created.id, version: created.version } });
    } catch (error) {
      console.error("[grammar] failed to apply:", errorMessage(error));
      res.status(400).json({
        ok: false,
        error: errorMessage(error),
        rolledBackTo: previous?.version ?? null,
      });
    }
  });

  const publicDir = path.resolve(__dirname, "../../public");

  app.get("/", (_req: Request, res: Response) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });
  app.get("/scripts", (_req: Request, res: Response) => {
    res.sendFile(path.join(publicDir, "scripts.html"));
  });
  app.get("/editor", (_req: Request, res: Response) => {
    res.sendFile(path.join(publicDir, "editor.html"));
  });
  app.get("/logs", (_req: Request, res: Response) => {
    res.sendFile(path.join(publicDir, "logs.html"));
  });

  app.use(express.static(publicDir));

  return app;
}

function compileCode(code: string): void {
  optimize(parse(code));
}

function toScriptJson(script: { id: number; title: string; code: string; version: number; isActive: boolean }): Record<string, unknown> {
  let requiredVariables: string[] = [];
  try {
    requiredVariables = collectVariables(parse(script.code));
  } catch {
    requiredVariables = [];
  }
  return {
    id: script.id,
    title: script.title,
    code: script.code,
    version: script.version,
    isActive: script.isActive,
    requiredVariables,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export { PORT };