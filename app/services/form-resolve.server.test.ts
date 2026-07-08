import { describe, expect, it } from "vitest";
import { resolveFormConfig } from "./form-resolve.server";
import type { FormConfig } from "@prisma/client";

const config = (
  overrides: Partial<FormConfig> & Pick<FormConfig, "id" | "name">,
): FormConfig => ({
  shopId: "shop-1",
  scope: { type: "store_wide" },
  themeJson: {},
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe("resolveFormConfig", () => {
  it("prefers product scope over collection and store-wide", () => {
    const storeWide = config({
      id: "1",
      name: "Store",
      scope: { type: "store_wide" },
    });
    const collection = config({
      id: "2",
      name: "Collection",
      scope: { type: "collection", ids: ["gid://shopify/Collection/10"] },
    });
    const product = config({
      id: "3",
      name: "Product",
      scope: { type: "product", ids: ["123"] },
    });

    const resolved = resolveFormConfig([storeWide, collection, product], {
      productId: "123",
      collectionIds: ["10"],
    });

    expect(resolved?.id).toBe("3");
  });

  it("returns null when no active config matches", () => {
    const resolved = resolveFormConfig(
      [
        config({
          id: "1",
          name: "Collection only",
          scope: { type: "collection", ids: ["99"] },
        }),
      ],
      { collectionIds: ["10"] },
    );

    expect(resolved).toBeNull();
  });
});
