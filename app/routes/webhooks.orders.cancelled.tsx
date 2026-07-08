import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { enqueueWebhookOrRunInline } from "../queue/enqueue.server";
import { handleOrdersCancelled } from "../services/webhook-handlers.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop, payload } = await authenticate.webhook(request);

  await enqueueWebhookOrRunInline("orders/cancelled", { shop, payload }, () =>
    handleOrdersCancelled(shop, payload as Parameters<typeof handleOrdersCancelled>[1]),
  );

  console.log(`[webhook] ack ${topic} for ${shop}`);
  return new Response();
};
