import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import { getActiveShopByDomain } from "../services/shop.server";
import { recordFormAnalyticsEvent } from "../services/form-analytics.server";
import type { FormAnalyticsEventType } from "../types/form";
import { isRateLimited } from "../utils/rate-limit.server";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

const EVENT_TYPES: FormAnalyticsEventType[] = [
  "step_view",
  "submit_start",
  "submit_complete",
];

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

  let body: {
    shop?: string;
    form_config_id?: string;
    session_id?: string;
    step_number?: number;
    event_type?: FormAnalyticsEventType;
  };

  try {
    body = await request.json();
  } catch {
    return data(
      { error: { code: "invalid_json", message: "Invalid request body." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  const shopDomain = body.shop?.trim();
  const formConfigId = body.form_config_id?.trim();
  const sessionId = body.session_id?.trim();
  const stepNumber = Number(body.step_number);
  const eventType = body.event_type;

  if (
    !shopDomain ||
    !formConfigId ||
    !sessionId ||
    !Number.isFinite(stepNumber) ||
    !eventType ||
    !EVENT_TYPES.includes(eventType)
  ) {
    return data(
      { error: { code: "validation_error", message: "Invalid analytics payload." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  if (isRateLimited(`analytics:${shopDomain}:${ip}`)) {
    return data({ ok: true }, { headers: corsHeaders(origin) });
  }

  const shop = await getActiveShopByDomain(shopDomain);
  if (!shop) {
    return data(
      { error: { code: "shop_not_found", message: "Shop not found." } },
      { status: 400, headers: corsHeaders(origin) },
    );
  }

  const config = await prisma.formConfig.findFirst({
    where: { id: formConfigId, shopId: shop.id, isActive: true },
  });

  if (!config) {
    return data(
      { error: { code: "not_found", message: "Form not found." } },
      { status: 404, headers: corsHeaders(origin) },
    );
  }

  await recordFormAnalyticsEvent({
    shopId: shop.id,
    formConfigId,
    sessionId,
    stepNumber,
    eventType,
  });

  return data({ ok: true }, { headers: corsHeaders(origin) });
};
