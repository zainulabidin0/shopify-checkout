import { data, type LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { ensureShop } from "../services/shop.server";
import { getInventoryDashboard } from "../services/inventory.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session);
  const url = new URL(request.url);
  const productId = url.searchParams.get("product_id") ?? undefined;
  const locationId = url.searchParams.get("location_id") ?? undefined;

  const inventory = await getInventoryDashboard(shop.id, {
    productId,
    locationId,
    limit: 100,
  });

  return data({ inventory });
};
