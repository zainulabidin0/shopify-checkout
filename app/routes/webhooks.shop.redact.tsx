import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { enqueueWebhookOrRunInline } from "../queue/enqueue.server";
import { handleShopRedact } from "../services/webhook-handlers.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop } = await authenticate.webhook(request);

  await enqueueWebhookOrRunInline("shop/redact", { shop, payload: {} }, () =>
    handleShopRedact(shop),
  );

  console.log(`[webhook] ack ${topic} for ${shop}`);
  return new Response();
};
