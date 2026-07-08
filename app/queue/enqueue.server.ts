import { getRedisConnection } from "./connection.server";
import { QUEUE_NAMES } from "./queues.server";

type WebhookJobName =
  | "orders/paid"
  | "orders/cancelled"
  | "customers/data_request"
  | "customers/redact"
  | "shop/redact";

export async function enqueueWebhookJob(
  name: WebhookJobName,
  data: { shop: string; payload: unknown },
) {
  const { Queue } = await import("bullmq");
  const queue = new Queue(QUEUE_NAMES.webhooks, {
    connection: getRedisConnection(),
  });

  await queue.add(name, data, { jobId: `${name}:${data.shop}:${Date.now()}` });
  await queue.close();
}

export async function enqueueWebhookOrRunInline(
  name: WebhookJobName,
  data: { shop: string; payload: unknown },
  inline: () => Promise<void>,
) {
  try {
    if (!process.env.REDIS_URL) {
      await inline();
      return;
    }
    await enqueueWebhookJob(name, data);
  } catch (err) {
    console.warn(`[queue] enqueue failed for ${name}, running inline`, err);
    await inline();
  }
}
