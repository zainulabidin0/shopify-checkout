import { data, type LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import { getActiveShopByDomain } from "../services/shop.server";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const origin = request.headers.get("Origin");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  const url = new URL(request.url);
  const shopDomain = url.searchParams.get("shop")?.trim();
  const formConfigId = params.id;

  if (!shopDomain || !formConfigId) {
    return data(
      { error: { code: "validation_error", message: "shop and form config id required." } },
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

  const formConfig = await prisma.formConfig.findFirst({
    where: { id: formConfigId, shopId: shop.id, isActive: true },
    include: {
      fields: {
        orderBy: [{ stepNumber: "asc" }, { sortOrder: "asc" }],
      },
    },
  });

  if (!formConfig) {
    return data(
      { error: { code: "not_found", message: "Published form not found." } },
      { status: 404, headers: corsHeaders(origin) },
    );
  }

  return data(
    {
      id: formConfig.id,
      name: formConfig.name,
      theme: formConfig.themeJson,
      fields: formConfig.fields.map((f) => ({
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
