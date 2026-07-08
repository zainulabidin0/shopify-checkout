import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import { authenticate, unauthenticated } from "../shopify.server";
import { ensureShop, getActiveShopByDomain } from "../services/shop.server";
import { validateStorefrontSubmission } from "../services/form-validation.server";
import { createDraftOrderFromSubmission } from "../services/draft-order.server";
import { getVisibleFields } from "../services/conditional-logic.server";
import { recordFormAnalyticsEvent } from "../services/form-analytics.server";
import type { StorefrontSubmitBody, ThemeJson } from "../types/form";
import { isRateLimited } from "../utils/rate-limit.server";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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

  let body: StorefrontSubmitBody;
  try {
    body = await request.json();
  } catch {
    return data(
      { error: { code: "invalid_json", message: "Invalid request body." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  if (body.website) {
    return data(
      { error: { code: "spam_detected", message: "Submission rejected." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  const shopDomain = body.shop?.trim();
  if (!shopDomain || !body.form_config_id || !body.cart?.length) {
    return data(
      { error: { code: "validation_error", message: "Missing required fields." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  if (isRateLimited(`${shopDomain}:${ip}`)) {
    return data(
      { error: { code: "rate_limited", message: "Too many requests. Try again shortly." } },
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

  const formConfig = await prisma.formConfig.findFirst({
    where: { id: body.form_config_id, shopId: shop.id, isActive: true },
    include: { fields: { orderBy: [{ stepNumber: "asc" }, { sortOrder: "asc" }] } },
  });

  if (!formConfig) {
    return data(
      { error: { code: "form_not_found", message: "Form not found or not published." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  const fieldErrors = validateStorefrontSubmission(formConfig.fields, body);
  if (fieldErrors.length) {
    return data(
      { error: { code: "validation_error", message: "Validation failed.", fields: fieldErrors } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  const visibleFields = getVisibleFields(formConfig.fields, body.responses);
  const submissionBody: StorefrontSubmitBody = {
    ...body,
    responses: visibleFields
      .filter((f) => f.fieldType !== "quantity")
      .map((f) => ({
        form_field_id: f.id,
        value: body.responses.find((r) => r.form_field_id === f.id)?.value ?? "",
      })),
  };

  try {
    const { admin } = await unauthenticated.admin(shopDomain);

    const customOrder = await prisma.customOrder.create({
      data: {
        shopId: shop.id,
        formConfigId: formConfig.id,
        shopifyDraftOrderId: "pending",
        status: "draft_created",
      },
    });

    const placed = await createDraftOrderFromSubmission(
      admin,
      submissionBody,
      formConfig.fields,
      customOrder.id,
      formConfig.themeJson as ThemeJson,
    );

    await prisma.$transaction([
      prisma.customOrder.update({
        where: { id: customOrder.id },
        data: {
          shopifyDraftOrderId: placed.draftOrderId,
          shopifyOrderId: placed.orderId ?? null,
          status: placed.mode === "direct_order" ? "order_placed" : "checkout_started",
        },
      }),
      prisma.formResponse.createMany({
        data: submissionBody.responses.map((r) => ({
          customOrderId: customOrder.id,
          formFieldId: r.form_field_id,
          value: r.value,
        })),
      }),
    ]);

    void recordFormAnalyticsEvent({
      shopId: shop.id,
      formConfigId: formConfig.id,
      sessionId: `submit-${customOrder.id}`,
      stepNumber: 1,
      eventType: "submit_complete",
    }).catch(() => {});

    if (placed.mode === "direct_order") {
      return data(
        {
          mode: "direct_order",
          order_id: placed.orderId,
          order_name: placed.orderName,
          order_status_url: placed.orderStatusUrl,
          message: "Order placed successfully.",
        },
        { status: 200, headers: corsHeaders(origin) },
      );
    }

    return data(
      {
        mode: "checkout",
        checkout_url: placed.invoiceUrl,
      },
      { status: 200, headers: corsHeaders(origin) },
    );
  } catch (err) {
    console.error("[storefront/submit]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    const isThrottled = /throttl/i.test(message);

    return data(
      {
        error: {
          code: isThrottled ? "service_unavailable" : "checkout_failed",
          message: isThrottled
            ? "Checkout is temporarily unavailable. Please try again."
            : "Unable to start checkout. Please try again.",
        },
      },
      { status: isThrottled ? 503 : 500, headers: corsHeaders(origin) },
    );
  }
};
