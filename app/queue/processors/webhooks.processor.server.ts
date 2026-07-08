import type { Processor } from "bullmq";
import { Worker } from "bullmq";
import { getRedisConnection } from "../connection.server";
import { QUEUE_NAMES } from "../queues.server";
import {
  handleCustomersDataRequest,
  handleCustomersRedact,
  handleOrdersCancelled,
  handleOrdersPaid,
  handleShopRedact,
} from "../../services/webhook-handlers.server";

export const webhooksProcessor: Processor = async (job) => {
  const { shop, payload } = job.data as { shop: string; payload: unknown };

  switch (job.name) {
    case "orders/paid":
      await handleOrdersPaid(shop, payload as Parameters<typeof handleOrdersPaid>[1]);
      break;
    case "orders/cancelled":
      await handleOrdersCancelled(shop, payload as Parameters<typeof handleOrdersCancelled>[1]);
      break;
    case "customers/data_request":
      await handleCustomersDataRequest(shop, payload as Parameters<typeof handleCustomersDataRequest>[1]);
      break;
    case "customers/redact":
      await handleCustomersRedact(shop, payload as Parameters<typeof handleCustomersRedact>[1]);
      break;
    case "shop/redact":
      await handleShopRedact(shop);
      break;
    default:
      console.warn(`[worker] unknown webhook job: ${job.name}`);
  }
};

export function startWebhookWorkers(): Worker[] {
  return [
    new Worker(QUEUE_NAMES.webhooks, webhooksProcessor, {
      connection: getRedisConnection(),
      concurrency: 10,
    }),
  ];
}
