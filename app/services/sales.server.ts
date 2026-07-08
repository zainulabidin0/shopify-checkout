import prisma from "../db.server";

type LineItem = {
  product_id?: number;
  variant_id?: number;
  quantity?: number;
  price?: string;
};

export async function recordSalesFromOrder(
  shopId: string,
  orderGid: string,
  lineItems: LineItem[],
  channel: "custom_form" | "standard_checkout",
) {
  const existing = await prisma.salesRecord.count({
    where: { shopId, orderId: orderGid },
  });
  if (existing > 0) return;

  await prisma.salesRecord.createMany({
    data: lineItems.map((item) => ({
      shopId,
      orderId: orderGid,
      productId: item.product_id
        ? `gid://shopify/Product/${item.product_id}`
        : "unknown",
      variantId: item.variant_id
        ? `gid://shopify/ProductVariant/${item.variant_id}`
        : "unknown",
      quantity: item.quantity ?? 1,
      revenue: Number(item.price ?? 0) * (item.quantity ?? 1),
      channel,
    })),
  });
}

export async function getSalesDashboard(
  shopId: string,
  filters: {
    productId?: string;
    variantId?: string;
    channel?: string;
    limit?: number;
  },
) {
  return prisma.salesRecord.findMany({
    where: {
      shopId,
      ...(filters.productId ? { productId: filters.productId } : {}),
      ...(filters.variantId ? { variantId: filters.variantId } : {}),
      ...(filters.channel ? { channel: filters.channel } : {}),
    },
    orderBy: { recordedAt: "desc" },
    take: filters.limit ?? 100,
  });
}

export async function getSalesSummary(shopId: string) {
  const records = await prisma.salesRecord.groupBy({
    by: ["channel"],
    where: { shopId },
    _sum: { revenue: true, quantity: true },
    _count: { id: true },
  });
  return records;
}
