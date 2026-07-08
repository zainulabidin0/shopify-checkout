import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { enqueueWebhookOrRunInline } from "../queue/enqueue.server";
import { handleCustomersDataRequest } from "../services/webhook-handlers.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop, payload } = await authenticate.webhook(request);

  await enqueueWebhookOrRunInline("customers/data_request", { shop, payload }, () =>
    handleCustomersDataRequest(shop, payload as Parameters<typeof handleCustomersDataRequest>[1]),
  );

  console.log(`[webhook] ack ${topic} for ${shop}`);
  return new Response();
};
