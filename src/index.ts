import express from "express";

import { createApiRouter } from "./api";

const PORT = Number(process.env.PORT ?? 3000);

const app = express();

app.use(express.json());
app.use("/api", createApiRouter());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.listen(PORT, () => {
  console.log(`DSL-платформа запущена: http://localhost:${PORT}`);
});