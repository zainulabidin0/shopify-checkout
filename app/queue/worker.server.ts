import { Worker } from "bullmq";
import { getRedisConnection } from "./connection.server";
import { QUEUE_NAMES } from "./queues.server";
import { startWebhookWorkers } from "./processors/webhooks.processor.server";
import { reconcileInventoryForShop, recordInventorySnapshot } from "../services/inventory.server";
import prisma from "../db.server";

async function inventorySyncProcessor(job: {
  name: string;
  data: { shop?: string; payload?: unknown };
}) {
  if (job.name === "inventory_levels/update" && job.data.shop) {
    await recordInventorySnapshot(
      job.data.shop,
      job.data.payload as Parameters<typeof recordInventorySnapshot>[1],
    );
    return;
  }
  if (job.name === "reconcile-all") {
    const shops = await prisma.shop.findMany({
      where: { uninstalledAt: null },
      select: { shopifyDomain: true },
    });
    for (const { shopifyDomain } of shops) {
      await reconcileInventoryForShop(shopifyDomain);
    }
    return;
  }
  if (job.data.shop) {
    await reconcileInventoryForShop(job.data.shop);
  }
}

// Nightly reconciliation: schedule every 24h when worker starts
async function scheduleReconciliation() {
  const { Queue } = await import("bullmq");
  const queue = new Queue(QUEUE_NAMES.inventorySync, {
    connection: getRedisConnection(),
  });
  await queue.add(
    "reconcile-all",
    {},
    {
      repeat: { pattern: "0 2 * * *" },
      jobId: "nightly-inventory-reconcile",
    },
  );
  await queue.close();
}

if (process.env.REDIS_URL) {
  scheduleReconciliation().catch((err) =>
    console.warn("[worker] could not schedule reconciliation", err),
  );
}

const workers: Worker[] = [
  ...startWebhookWorkers(),
  new Worker(QUEUE_NAMES.inventorySync, inventorySyncProcessor, {
    connection: getRedisConnection(),
    concurrency: 5,
  }),
];

for (const worker of workers) {
  worker.on("failed", (job, err) => {
    console.error(`[worker] job ${job?.name} (${job?.id}) failed:`, err.message);
  });
}

async function shutdown() {
  console.log("[worker] shutting down...");
  await Promise.all(workers.map((w) => w.close()));
  await getRedisConnection().quit();
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

console.log("[worker] started; listening on queues:", Object.values(QUEUE_NAMES).join(", "));
