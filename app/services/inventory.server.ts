import prisma from "../db.server";
import { unauthenticated } from "../shopify.server";

const INVENTORY_ITEM_QUERY = `#graphql
  query inventoryItem($id: ID!) {
    inventoryItem(id: $id) {
      id
      variant {
        id
        product { id }
      }
    }
  }
`;

export async function recordInventorySnapshot(
  shopDomain: string,
  payload: {
    inventory_item_id?: number;
    location_id?: number;
    available?: number;
  },
) {
  const shop = await prisma.shop.findFirst({
    where: { shopifyDomain: shopDomain, uninstalledAt: null },
  });
  if (!shop || payload.inventory_item_id == null || payload.location_id == null) {
    return;
  }

  let variantId = `gid://shopify/InventoryItem/${payload.inventory_item_id}`;
  let productId = variantId;

  try {
    const { admin } = await unauthenticated.admin(shopDomain);
    const res = await admin.graphql(INVENTORY_ITEM_QUERY, {
      variables: {
        id: `gid://shopify/InventoryItem/${payload.inventory_item_id}`,
      },
    });
    const json = await res.json();
    const variant = json.data?.inventoryItem?.variant;
    if (variant?.id) {
      variantId = variant.id;
      productId = variant.product?.id ?? variantId;
    }
  } catch (err) {
    console.warn("[inventory] GraphQL lookup failed, storing item id", err);
  }

  await prisma.inventorySnapshot.create({
    data: {
      shopId: shop.id,
      productId,
      variantId,
      locationId: `gid://shopify/Location/${payload.location_id}`,
      available: payload.available ?? 0,
      onHand: payload.available ?? 0,
      committed: 0,
      incoming: 0,
    },
  });

  await prisma.syncLog.create({
    data: {
      shopId: shop.id,
      resourceType: "webhook:inventory_levels/update",
      status: "success",
    },
  });
}

export async function reconcileInventoryForShop(shopDomain: string) {
  const shop = await prisma.shop.findFirst({
    where: { shopifyDomain: shopDomain, uninstalledAt: null },
  });
  if (!shop) return;

  const LOCATIONS_QUERY = `#graphql
    query locations {
      locations(first: 20) {
        edges { node { id } }
      }
    }
  `;

  const LEVELS_QUERY = `#graphql
    query levels($locationId: ID!, $after: String) {
      location(id: $locationId) {
        inventoryLevels(first: 50, after: $after) {
          edges {
            node {
              available
              item {
                id
                variant { id product { id } }
              }
            }
          }
          pageInfo { hasNextPage endCursor }
        }
      }
    }
  `;

  try {
    const { admin } = await unauthenticated.admin(shopDomain);
    const locRes = await admin.graphql(LOCATIONS_QUERY);
    const locJson = await locRes.json();
    const locations =
      locJson.data?.locations?.edges?.map(
        (e: { node: { id: string } }) => e.node.id,
      ) ?? [];

    let count = 0;
    for (const locationId of locations) {
      let cursor: string | null = null;
      let hasNext = true;
      while (hasNext) {
        const res: Awaited<ReturnType<typeof admin.graphql>> = await admin.graphql(
          LEVELS_QUERY,
          {
            variables: { locationId, after: cursor },
          },
        );
        const json: {
          data?: {
            location?: {
              inventoryLevels?: {
                edges?: Array<{
                  node: {
                    available?: number;
                    item?: { variant?: { id: string; product?: { id: string } } };
                  };
                }>;
                pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
              };
            };
          };
        } = await res.json();
        const levels = json.data?.location?.inventoryLevels;
        for (const edge of levels?.edges ?? []) {
          const node = edge.node;
          const variant = node.item?.variant;
          if (!variant?.id) continue;
          await prisma.inventorySnapshot.create({
            data: {
              shopId: shop.id,
              productId: variant.product?.id ?? variant.id,
              variantId: variant.id,
              locationId,
              available: node.available ?? 0,
              onHand: node.available ?? 0,
              committed: 0,
              incoming: 0,
            },
          });
          count++;
        }
        hasNext = Boolean(levels?.pageInfo?.hasNextPage);
        cursor = levels?.pageInfo?.endCursor ?? null;
      }
    }

    await prisma.syncLog.create({
      data: {
        shopId: shop.id,
        resourceType: "inventory:reconciliation",
        status: "success",
        errorMessage: `snapshots=${count}`,
      },
    });
  } catch (err) {
    await prisma.syncLog.create({
      data: {
        shopId: shop.id,
        resourceType: "inventory:reconciliation",
        status: "failed",
        errorMessage: err instanceof Error ? err.message : String(err),
      },
    });
    throw err;
  }
}

export async function getInventoryDashboard(
  shopId: string,
  filters: { productId?: string; locationId?: string; limit?: number },
) {
  const rows = await prisma.inventorySnapshot.findMany({
    where: {
      shopId,
      ...(filters.productId ? { productId: filters.productId } : {}),
      ...(filters.locationId ? { locationId: filters.locationId } : {}),
    },
    orderBy: { recordedAt: "desc" },
    take: filters.limit ?? 100,
  });

  const LOW_STOCK = 10;
  return rows.map((r) => ({
    ...r,
    lowStock: r.available <= LOW_STOCK,
  }));
}
