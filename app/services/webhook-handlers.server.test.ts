import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  shop: {
    findFirst: vi.fn(),
  },
  customOrder: {
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  syncLog: {
    create: vi.fn(),
  },
};

vi.mock("../db.server", () => ({
  default: prismaMock,
}));

describe("handleOrdersPaid", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("matches custom order via note attribute and marks paid", async () => {
    const { handleOrdersPaid } = await import("./webhook-handlers.server");

    prismaMock.shop.findFirst.mockResolvedValue({ id: "shop-1" });
    prismaMock.customOrder.findFirst.mockResolvedValue({
      id: "co-1",
      status: "checkout_started",
      shopifyOrderId: null,
    });
    prismaMock.customOrder.update.mockResolvedValue({});
    prismaMock.syncLog.create.mockResolvedValue({});

    await handleOrdersPaid("test.myshopify.com", {
      admin_graphql_api_id: "gid://shopify/Order/99",
      note_attributes: [{ name: "_ccf_internal_id", value: "co-1" }],
    });

    expect(prismaMock.customOrder.update).toHaveBeenCalledWith({
      where: { id: "co-1" },
      data: {
        status: "paid",
        shopifyOrderId: "gid://shopify/Order/99",
      },
    });
  });

  it("is idempotent when order already paid", async () => {
    const { handleOrdersPaid } = await import("./webhook-handlers.server");

    prismaMock.shop.findFirst.mockResolvedValue({ id: "shop-1" });
    prismaMock.customOrder.findFirst.mockResolvedValue({
      id: "co-1",
      status: "paid",
      shopifyOrderId: "gid://shopify/Order/99",
    });

    await handleOrdersPaid("test.myshopify.com", {
      admin_graphql_api_id: "gid://shopify/Order/99",
      note_attributes: [{ name: "_ccf_internal_id", value: "co-1" }],
    });

    expect(prismaMock.customOrder.update).not.toHaveBeenCalled();
  });
});
