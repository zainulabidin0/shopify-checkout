import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate, PRO_PLAN } from "../shopify.server";
import { getBillingStatus } from "../services/billing.server";
import { isBillingTestMode, PRO_PLAN_PRICE } from "../config/billing";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { billing } = await authenticate.admin(request);
  const status = await getBillingStatus(billing);
  return { status };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { billing } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "subscribe");

  if (intent === "subscribe") {
    const url = new URL(request.url);
    return billing.request({
      plan: PRO_PLAN,
      isTest: isBillingTestMode(),
      returnUrl: `${url.origin}/app/billing`,
    });
  }

  return null;
};

export default function BillingPage() {
  const { status } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  return (
    <s-page heading="Billing">
      <s-section heading="Current plan">
        <s-stack direction="block" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-heading>{status.plan === "pro" ? "Pro" : "Free"}</s-heading>
            {status.plan === "pro" ? (
              <s-paragraph>
                {status.on_trial
                  ? `Trial active — ${status.trial_days_remaining} day(s) remaining on your subscription.`
                  : "You have full access to all features."}
              </s-paragraph>
            ) : (
              <s-paragraph>
                Free tier includes {status.limits.maxForms} form config and core checkout
                handoff. Upgrade for unlimited forms and full analytics.
              </s-paragraph>
            )}
          </s-box>

          {status.plan === "free" && (
            <s-box padding="base" borderWidth="base" borderRadius="base">
              <s-heading>Pro — ${PRO_PLAN_PRICE.amount}/month</s-heading>
              <s-paragraph>
                {PRO_PLAN_PRICE.trialDays}-day free trial · Unlimited forms · Full analytics
                · File uploads · Conditional logic
              </s-paragraph>
              <Form method="post">
                <input type="hidden" name="intent" value="subscribe" />
                <s-button type="submit" {...(isSubmitting ? { loading: true } : {})}>
                  Start {PRO_PLAN_PRICE.trialDays}-day trial
                </s-button>
              </Form>
              {status.is_test_mode && (
                <s-paragraph>Billing test mode is on — no real charges on dev stores.</s-paragraph>
              )}
            </s-box>
          )}

          {status.plan === "pro" && status.subscription_name && (
            <s-paragraph>
              Active subscription: {status.subscription_name}
            </s-paragraph>
          )}
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
