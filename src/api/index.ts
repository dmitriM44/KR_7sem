import { Router } from "express";

import { ping } from "../core";
import { scriptCache } from "../core/cache";

export function createApiRouter(): Router {
  const router = Router();

  router.get("/ping", (_req, res) => {
    res.json(ping());
  });

  const scripts = Router();

  scripts.post("/:id/reload", async (req, res) => {
    try {
      const compiled = await scriptCache.reloadScript(req.params.id);
      res.json({ ok: true, id: compiled.id, version: compiled.version });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(404).json({ ok: false, error: message });
    }
  });

  scripts.post("/:id/evaluate", async (req, res) => {
    try {
      const context: Record<string, any> = req.body?.context ?? {};
      const result = await scriptCache.evaluate(req.params.id, context);
      res.json({ ok: true, result });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(400).json({ ok: false, error: message });
    }
  });

  router.use("/scripts", scripts);

  return router;
}