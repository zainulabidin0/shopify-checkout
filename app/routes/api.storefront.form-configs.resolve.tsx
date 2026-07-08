import { data, type LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import { getActiveShopByDomain } from "../services/shop.server";
import type { FormField } from "@prisma/client";
import { resolveFormConfig } from "../services/form-resolve.server";

type ResolvedConfig = Awaited<
  ReturnType<typeof prisma.formConfig.findMany>
>[number] & { fields: FormField[] };

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const origin = request.headers.get("Origin");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  const url = new URL(request.url);
  const shopDomain = url.searchParams.get("shop")?.trim();
  const productId = url.searchParams.get("product_id") ?? undefined;
  const collectionIds = url.searchParams
    .get("collection_ids")
    ?.split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (!shopDomain) {
    return data(
      { error: { code: "validation_error", message: "shop is required." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  const shop = await getActiveShopByDomain(shopDomain);
  if (!shop) {
    return data(
      { error: { code: "shop_not_found", message: "Shop not found." } },
      { status: 404, headers: corsHeaders(origin) },
    );
  }

  const configs = await prisma.formConfig.findMany({
    where: { shopId: shop.id, isActive: true },
    include: {
      fields: {
        orderBy: [{ stepNumber: "asc" }, { sortOrder: "asc" }],
      },
    },
  });

  const resolved = resolveFormConfig(configs, { productId, collectionIds }) as ResolvedConfig | null;

  if (!resolved) {
    return data(
      { error: { code: "not_found", message: "No matching published form." } },
      { status: 404, headers: corsHeaders(origin) },
    );
  }

  const fields = resolved.fields;

  return data(
    {
      id: resolved.id,
      name: resolved.name,
      theme: resolved.themeJson,
      fields: fields.map((f) => ({
        id: f.id,
        field_type: f.fieldType,
        label: f.label,
        options: f.optionsJson,
        validation_rules: f.validationRules,
        conditional_logic: f.conditionalLogic,
        step_number: f.stepNumber,
        sort_order: f.sortOrder,
      })),
    },
    { headers: corsHeaders(origin) },
  );
};
