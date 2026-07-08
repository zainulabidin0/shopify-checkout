import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { authenticate, PRO_PLAN } from "../shopify.server";
import { isBillingTestMode } from "../config/billing";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }
  return data({ error: { code: "method_not_allowed", message: "Use POST." } }, { status: 405 });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  if (request.method !== "POST") {
    return data({ error: { code: "method_not_allowed", message: "Use POST." } }, { status: 405 });
  }

  const { billing } = await authenticate.admin(request);
  const url = new URL(request.url);
  const returnUrl =
    url.searchParams.get("return_url") ?? `${url.origin}/app/billing`;

  return billing.request({
    plan: PRO_PLAN,
    isTest: isBillingTestMode(),
    returnUrl,
  });
};
