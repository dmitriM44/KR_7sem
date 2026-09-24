import "dotenv/config";

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  await prisma.executionLog.deleteMany();
  await prisma.dslScript.deleteMany();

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
      inputData: { order_total: 6000 },
      result: true,
      executionTimeMs: 12,
    },
  });

  await prisma.executionLog.create({
    data: {
      scriptId: orderThreshold.id,
      inputData: { order_total: 1200 },
      result: false,
      executionTimeMs: 8,
    },
  });

  await prisma.executionLog.create({
    data: {
      scriptId: earlyBird.id,
      inputData: { vip: true, total: 15000 },
      result: true,
      executionTimeMs: 15,
    },
  });

  const scripts = await prisma.dslScript.findMany({
    include: { executionLogs: true },
    orderBy: { id: "asc" },
  });

  console.log(JSON.stringify(scripts, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });