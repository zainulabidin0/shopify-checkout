import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import { unauthenticated } from "../shopify.server";
import { getActiveShopByDomain } from "../services/shop.server";
import { uploadFileToShopify, validateUploadFile } from "../services/file-upload.server";
import type { ValidationRules } from "../types/form";
import { isRateLimited } from "../utils/rate-limit.server";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin")) });
  }
  return data({ error: { code: "method_not_allowed", message: "Use POST." } }, { status: 405 });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const origin = request.headers.get("Origin");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (request.method !== "POST") {
    return data(
      { error: { code: "method_not_allowed", message: "Use POST." } },
      { status: 405, headers: corsHeaders(origin) },
    );
  }

  const ip = request.headers.get("x-forwarded-for") ?? "unknown";
  const formData = await request.formData();
  const shopDomain = String(formData.get("shop") ?? "").trim();
  const formConfigId = String(formData.get("form_config_id") ?? "").trim();
  const fieldId = String(formData.get("form_field_id") ?? "").trim();
  const file = formData.get("file");

  if (!shopDomain || !formConfigId || !fieldId || !(file instanceof File)) {
    return data(
      { error: { code: "validation_error", message: "Missing upload fields." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  if (isRateLimited(`upload:${shopDomain}:${ip}`)) {
    return data(
      { error: { code: "rate_limited", message: "Too many uploads. Try again shortly." } },
      { status: 429, headers: corsHeaders(origin) },
    );
  }

  const shop = await getActiveShopByDomain(shopDomain);
  if (!shop) {
    return data(
      { error: { code: "shop_not_found", message: "Shop not found." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  const field = await prisma.formField.findFirst({
    where: {
      id: fieldId,
      fieldType: "file_upload",
      formConfig: { id: formConfigId, shopId: shop.id, isActive: true },
    },
  });

  if (!field) {
    return data(
      { error: { code: "not_found", message: "File field not found." } },
      { status: 404, headers: corsHeaders(origin) },
    );
  }

  const rules = field.validationRules as ValidationRules;
  const validationError = validateUploadFile(file, rules);
  if (validationError) {
    return data(
      { error: { code: "validation_error", message: validationError } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { admin } = await unauthenticated.admin(shopDomain);
    const url = await uploadFileToShopify(admin, {
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      buffer,
    });

    return data({ url }, { headers: corsHeaders(origin) });
  } catch (err) {
    console.error("[storefront/upload]", err);
    return data(
      { error: { code: "upload_failed", message: "Unable to upload file. Try again." } },
      { status: 500, headers: corsHeaders(origin) },
    );
  }
};
