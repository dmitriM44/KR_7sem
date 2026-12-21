import "dotenv/config";

import { PrismaClient } from "@prisma/client";

import defaultGrammar from "../core/grammar/default-grammar.json";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  if (process.env.DSL_DEMO_SEED !== "1") throw new Error("Для одноразовой БД установите DSL_DEMO_SEED=1");
  await prisma.executionLog.deleteMany();
  await prisma.dslScript.deleteMany();
  await prisma.grammarVersion.deleteMany();

  await prisma.grammarVersion.create({
    data: {
      definition: defaultGrammar as object,
      version: 1,
      isActive: true,
    },
  });

  const orderThreshold = await prisma.dslScript.create({
    data: {
      title: "Порог суммы заказа",
      code: "order_total > 5000",
      version: 1,
      isActive: true,
    },
  });

  const earlyBird = await prisma.dslScript.create({
    data: {
      title: "Скидка для VIP",
      code: "vip && total >= 10000",
      version: 2,
      isActive: true,
    },
  });

  await prisma.executionLog.create({
    data: {
      scriptId: orderThreshold.id,
      scriptVersion: 1,
      grammarVersion: 1,
      inputData: { order_total: 6000 },
      result: true,
      executionTimeMs: 12,
      nodesBefore: 3,
      nodesAfter: 3,
      status: "ok",
    },
  });

  await prisma.executionLog.create({
    data: {
      scriptId: orderThreshold.id,
      scriptVersion: 1,
      grammarVersion: 1,
      inputData: { order_total: 1200 },
      result: false,
      executionTimeMs: 8,
      nodesBefore: 3,
      nodesAfter: 3,
      status: "ok",
    },
  });

  await prisma.executionLog.create({
    data: {
      scriptId: earlyBird.id,
      scriptVersion: 2,
      grammarVersion: 1,
      inputData: { vip: true, total: 15000 },
      result: true,
      executionTimeMs: 15,
      nodesBefore: 5,
      nodesAfter: 5,
      status: "ok",
    },
  });

  await prisma.dslScript.create({
    data: { title: "Стоимость с доставкой", code: "price * quantity + (2 + 3)" },
  });

  const scripts = await prisma.dslScript.findMany({
    include: { executionLogs: true },
    orderBy: { id: "asc" },
  });
  const grammar = await prisma.grammarVersion.findMany({ orderBy: { id: "asc" } });

  console.log(JSON.stringify({ grammar, scripts }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
