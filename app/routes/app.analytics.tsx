import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShop } from "../services/shop.server";
import { getInventoryDashboard } from "../services/inventory.server";
import { getSalesDashboard, getSalesSummary } from "../services/sales.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session);

  const [inventory, sales, summary, syncLogs] = await Promise.all([
    getInventoryDashboard(shop.id, { limit: 50 }),
    getSalesDashboard(shop.id, { limit: 50 }),
    getSalesSummary(shop.id),
    prisma.syncLog.findMany({
      where: { shopId: shop.id },
      orderBy: { syncedAt: "desc" },
      take: 20,
    }),
  ]);

  const lowStockCount = inventory.filter((r) => r.lowStock).length;
  const customFormSales = summary.find((s) => s.channel === "custom_form");

  return { inventory, sales, lowStockCount, customFormSales, syncLogs };
};

export default function Analytics() {
  const { inventory, sales, lowStockCount, customFormSales, syncLogs } =
    useLoaderData<typeof loader>();

  return (
    <s-page heading="Analytics">
      <s-section heading="Overview">
        <s-stack direction="inline" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Low stock items</s-text>
            <s-heading>{lowStockCount}</s-heading>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Custom form revenue</s-text>
            <s-heading>
              {customFormSales?._sum.revenue?.toString() ?? "0"}
            </s-heading>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Custom form orders</s-text>
            <s-heading>{customFormSales?._count.id ?? 0}</s-heading>
          </s-box>
        </s-stack>
      </s-section>

      <s-section heading="Inventory (latest snapshots)">
        {inventory.length === 0 ? (
          <s-paragraph>No inventory data yet. Change stock in Shopify admin to trigger a webhook.</s-paragraph>
        ) : (
          <s-stack direction="block" gap="base">
            {inventory.slice(0, 15).map((row) => (
              <s-box
                key={row.id}
                padding="base"
                borderWidth="base"
                borderRadius="base"
                background={row.lowStock ? "subdued" : undefined}
              >
                <s-stack direction="inline" gap="base">
                  <s-text>{row.variantId}</s-text>
                  <s-text>Available: {row.available}</s-text>
                  {row.lowStock && <s-text>⚠ Low stock</s-text>}
                </s-stack>
              </s-box>
            ))}
          </s-stack>
        )}
      </s-section>

      <s-section heading="Sales (recent)">
        {sales.length === 0 ? (
          <s-paragraph>No sales records yet. Complete a checkout to populate data.</s-paragraph>
        ) : (
          <s-stack direction="block" gap="base">
            {sales.slice(0, 15).map((row) => (
              <s-box key={row.id} padding="base" borderWidth="base" borderRadius="base">
                <s-stack direction="inline" gap="base">
                  <s-text>{row.channel}</s-text>
                  <s-text>Qty {row.quantity}</s-text>
                  <s-text>Revenue {row.revenue.toString()}</s-text>
                </s-stack>
              </s-box>
            ))}
          </s-stack>
        )}
      </s-section>

      <s-section heading="Sync health">
        {syncLogs.length === 0 ? (
          <s-paragraph>No sync logs yet.</s-paragraph>
        ) : (
          <s-stack direction="block" gap="base">
            {syncLogs.map((log) => (
              <s-box key={log.id} padding="base" borderWidth="base" borderRadius="base">
                <s-stack direction="inline" gap="base">
                  <s-text>{log.resourceType}</s-text>
                  <s-text>{log.status}</s-text>
                  <s-text>{new Date(log.syncedAt).toLocaleString()}</s-text>
                </s-stack>
                {log.errorMessage && <s-text>{log.errorMessage}</s-text>}
              </s-box>
            ))}
          </s-stack>
        )}
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
