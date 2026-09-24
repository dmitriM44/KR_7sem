import { Router } from "express";

import { ping } from "../core";

export function createApiRouter(): Router {
  const router = Router();

  router.get("/ping", (_req, res) => {
    res.json(ping());
  });

  return router;
}