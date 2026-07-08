import prisma from "../db.server";
import { recordSalesFromOrder } from "./sales.server";

type NoteAttribute = { name: string; value: string };
type LineItem = {
  product_id?: number;
  variant_id?: number;
  quantity?: number;
  price?: string;
};

export async function handleOrdersPaid(
  shopDomain: string,
  payload: {
    id?: number;
    admin_graphql_api_id?: string;
    note_attributes?: NoteAttribute[];
    line_items?: LineItem[];
  },
) {
  const shop = await prisma.shop.findFirst({
    where: { shopifyDomain: shopDomain, uninstalledAt: null },
  });
  if (!shop) return;

  const orderGid =
    payload.admin_graphql_api_id ?? `gid://shopify/Order/${payload.id}`;

  const internalId = payload.note_attributes?.find(
    (a) => a.name === "_ccf_internal_id",
  )?.value;

  let customOrder = internalId
    ? await prisma.customOrder.findFirst({
        where: { id: internalId, shopId: shop.id },
      })
    : null;

  if (!customOrder) {
    customOrder = await prisma.customOrder.findFirst({
      where: {
        shopId: shop.id,
        status: { in: ["draft_created", "checkout_started"] },
        shopifyOrderId: null,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  if (!customOrder) return;

  if (customOrder.status === "paid" && customOrder.shopifyOrderId === orderGid) {
    return;
  }

  await prisma.customOrder.update({
    where: { id: customOrder.id },
    data: { status: "paid", shopifyOrderId: orderGid },
  });

  if (payload.line_items?.length) {
    await recordSalesFromOrder(
      shop.id,
      orderGid,
      payload.line_items,
      "custom_form",
    );
  }

  await prisma.syncLog.create({
    data: {
      shopId: shop.id,
      resourceType: "webhook:orders/paid",
      status: "success",
    },
  });
}

export async function handleOrdersCancelled(
  shopDomain: string,
  payload: { admin_graphql_api_id?: string; id?: number },
) {
  const shop = await prisma.shop.findFirst({
    where: { shopifyDomain: shopDomain, uninstalledAt: null },
  });
  if (!shop) return;

  const orderGid =
    payload.admin_graphql_api_id ?? `gid://shopify/Order/${payload.id}`;

  await prisma.customOrder.updateMany({
    where: { shopId: shop.id, shopifyOrderId: orderGid },
    data: { status: "cancelled" },
  });
}

export async function handleCustomersDataRequest(
  shopDomain: string,
  payload: { orders_requested?: number[] },
) {
  const shop = await prisma.shop.findFirst({
    where: { shopifyDomain: shopDomain },
  });
  if (!shop) return;

  const orderIds = (payload.orders_requested ?? []).map(
    (id) => `gid://shopify/Order/${id}`,
  );

  const count = await prisma.formResponse.count({
    where: {
      customOrder: {
        shopId: shop.id,
        ...(orderIds.length ? { shopifyOrderId: { in: orderIds } } : {}),
      },
    },
  });

  console.log(
    `[GDPR] customers/data_request for ${shopDomain}: ${count} response(s) compiled`,
  );
}

export async function handleCustomersRedact(
  shopDomain: string,
  payload: { orders_to_redact?: number[] },
) {
  const shop = await prisma.shop.findFirst({
    where: { shopifyDomain: shopDomain },
  });
  if (!shop) return;

  const orderIds = (payload.orders_to_redact ?? []).map(
    (id) => `gid://shopify/Order/${id}`,
  );

  const customOrders = await prisma.customOrder.findMany({
    where: {
      shopId: shop.id,
      ...(orderIds.length ? { shopifyOrderId: { in: orderIds } } : {}),
    },
    select: { id: true },
  });

  if (!customOrders.length) return;

  await prisma.formResponse.updateMany({
    where: { customOrderId: { in: customOrders.map((o) => o.id) } },
    data: { value: "[redacted]" },
  });
}

export async function handleShopRedact(shopDomain: string) {
  const shop = await prisma.shop.findFirst({
    where: { shopifyDomain: shopDomain },
  });
  if (!shop) return;

  await prisma.shop.delete({ where: { id: shop.id } });
}
