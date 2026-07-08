import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { recordInventorySnapshot } from "../services/inventory.server";
import { getRedisConnection } from "../queue/connection.server";
import { QUEUE_NAMES } from "../queue/queues.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop, payload } = await authenticate.webhook(request);

  try {
    if (process.env.REDIS_URL) {
      const { Queue } = await import("bullmq");
      const queue = new Queue(QUEUE_NAMES.inventorySync, {
        connection: getRedisConnection(),
      });
      await queue.add("inventory_levels/update", { shop, payload });
      await queue.close();
    } else {
      await recordInventorySnapshot(
        shop,
        payload as Parameters<typeof recordInventorySnapshot>[1],
      );
    }
  } catch (err) {
    console.warn("[webhook] inventory queue failed, inline", err);
    await recordInventorySnapshot(
      shop,
      payload as Parameters<typeof recordInventorySnapshot>[1],
    );
  }

  console.log(`[webhook] ack ${topic} for ${shop}`);
  return new Response();
};
