import express from "express";

import { createApiRouter } from "./api";
import { scriptCache } from "./core/cache";

const PORT = Number(process.env.PORT ?? 3000);

const app = express();

app.use(express.json());
app.use("/api", createApiRouter());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

async function bootstrap(): Promise<void> {
  const loaded = await scriptCache.loadActiveScripts();
  console.log(`Загружено активных правил в кэш: ${loaded}`);

  app.listen(PORT, () => {
    console.log(`DSL-платформа запущена: http://localhost:${PORT}`);
  });
}

bootstrap().catch((error) => {
  console.error("Не удалось запустить сервер:", error);
  process.exit(1);
});