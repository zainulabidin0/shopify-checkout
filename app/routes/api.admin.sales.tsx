import { data, type LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { ensureShop } from "../services/shop.server";
import { getSalesDashboard, getSalesSummary } from "../services/sales.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session);
  const url = new URL(request.url);
  const productId = url.searchParams.get("product_id") ?? undefined;
  const variantId = url.searchParams.get("variant_id") ?? undefined;
  const channel = url.searchParams.get("channel") ?? undefined;

  const [sales, summary] = await Promise.all([
    getSalesDashboard(shop.id, { productId, variantId, channel, limit: 100 }),
    getSalesSummary(shop.id),
  ]);

  return data({ sales, summary });
};
