import { PORT, createApp } from "./api/server";
import { scriptCache } from "./core/cache";

const app = createApp();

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