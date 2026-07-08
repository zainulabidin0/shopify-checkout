import { Queue } from "bullmq";
import { getRedisConnection } from "./connection.server";

export const QUEUE_NAMES = {
  webhooks: "webhooks",
  inventorySync: "inventory-sync",
} as const;

const defaultJobOptions = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 1000 },
  removeOnComplete: { age: 24 * 3600, count: 1000 },
  removeOnFail: { age: 7 * 24 * 3600 },
};

declare global {
  // eslint-disable-next-line no-var
  var __queues: Record<string, Queue> | undefined;
}

function createQueue(name: string): Queue {
  return new Queue(name, {
    connection: getRedisConnection(),
    defaultJobOptions,
  });
}

export function getWebhooksQueue(): Queue {
  if (process.env.NODE_ENV !== "production") {
    if (!global.__queues) {
      global.__queues = {
        [QUEUE_NAMES.webhooks]: createQueue(QUEUE_NAMES.webhooks),
      };
    }
    return global.__queues[QUEUE_NAMES.webhooks];
  }
  return createQueue(QUEUE_NAMES.webhooks);
}
