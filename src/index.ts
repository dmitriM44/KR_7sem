import { PORT, createApp } from "./api/server";
import { scriptCache } from "./core/cache";
import { setCurrentGrammar } from "./core/grammar";
import { prisma } from "./db/prisma";

const app = createApp();

async function bootstrap(): Promise<void> {
  const activeGrammar = await prisma.grammarVersion.findFirst({
    where: { isActive: true },
    orderBy: { version: "desc" },
  });
  if (activeGrammar) {
    setCurrentGrammar(activeGrammar.definition, activeGrammar.version);
    console.log(`Active grammar loaded: v${activeGrammar.version}`);
  } else {
    console.log("Active grammar: built-in default");
  }

  const loaded = await scriptCache.loadActiveScripts();
  console.log(`Loaded active rules into cache: ${loaded}`);

  const server = app.listen(PORT, () => {
    const address = server.address();
    console.log(`DSL platform started: http://localhost:${typeof address === "object" && address ? address.port : PORT}`);
  });
}

bootstrap().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
