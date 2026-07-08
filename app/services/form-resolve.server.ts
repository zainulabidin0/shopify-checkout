import type { FormConfig } from "@prisma/client";
import type { FormScope } from "../types/form";

export type FormResolveContext = {
  productId?: string;
  collectionIds?: string[];
};

function normalizeGid(id: string, resource: "Product" | "Collection"): string {
  if (id.startsWith("gid://")) return id;
  return `gid://shopify/${resource}/${id}`;
}

function scopeMatches(
  scope: FormScope,
  context: FormResolveContext,
): boolean {
  if (scope.type === "store_wide") return true;

  if (scope.type === "product" && context.productId) {
    const productGid = normalizeGid(context.productId, "Product");
    return scope.ids.some(
      (id) => normalizeGid(id, "Product") === productGid,
    );
  }

  if (scope.type === "collection" && context.collectionIds?.length) {
    const collectionGids = new Set(
      context.collectionIds.map((id) => normalizeGid(id, "Collection")),
    );
    return scope.ids.some((id) =>
      collectionGids.has(normalizeGid(id, "Collection")),
    );
  }

  return false;
}

function scopePriority(scope: FormScope): number {
  if (scope.type === "product") return 3;
  if (scope.type === "collection") return 2;
  return 1;
}

export function resolveFormConfig(
  configs: FormConfig[],
  context: FormResolveContext,
): FormConfig | null {
  const active = configs.filter((c) => c.isActive);
  const matches = active.filter((c) =>
    scopeMatches(c.scope as FormScope, context),
  );

  if (!matches.length) return null;

  return matches.sort(
    (a, b) =>
      scopePriority(b.scope as FormScope) -
      scopePriority(a.scope as FormScope),
  )[0];
}
