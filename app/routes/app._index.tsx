import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShop } from "../services/shop.server";
import { getBillingStatus } from "../services/billing.server";
import { getSetupStatus } from "../services/onboarding.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing } = await authenticate.admin(request);
  const shop = await ensureShop(session);
  const billingStatus = await getBillingStatus(billing);
  const appUrl = process.env.SHOPIFY_APP_URL ?? new URL(request.url).origin;
  const setup = await getSetupStatus(shop.id, session.shop, appUrl);

  const formConfigs = await prisma.formConfig.findMany({
    where: { shopId: shop.id },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { fields: true } } },
  });

  return { formConfigs, billingStatus, setup };
};

export default function Index() {
  const { formConfigs, billingStatus, setup } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Custom checkout forms">
      <s-button slot="primary-action" href="/app/forms/new">
        Create form
      </s-button>

      <s-section heading="Form configs">
        {!setup.setup_complete && (
          <s-banner tone="warning">
            Complete setup to show the form on your storefront.{" "}
            <s-link href="/app/setup">Open setup guide</s-link>
          </s-banner>
        )}
        {billingStatus.plan === "free" && (
          <s-banner tone="info">
            Free plan: {billingStatus.limits.maxForms} form included.{" "}
            <s-link href="/app/billing">Upgrade to Pro</s-link> for unlimited forms.
          </s-banner>
        )}
        {formConfigs.length === 0 ? (
          <s-box padding="large" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="base">
              <s-heading>No forms yet</s-heading>
              <s-paragraph>
                Create a form config to replace the default add-to-cart flow with a custom
                pre-checkout form. Payment still happens on Shopify checkout.
              </s-paragraph>
              <s-button href="/app/forms/new">Create your first form</s-button>
            </s-stack>
          </s-box>
        ) : (
          <s-stack direction="block" gap="base">
            {formConfigs.map((config) => (
              <s-box
                key={config.id}
                padding="base"
                borderWidth="base"
                borderRadius="base"
              >
                <s-stack direction="inline" gap="base">
                  <s-link href={`/app/forms/${config.id}`}>{config.name}</s-link>
                  <s-link href={`/app/forms/${config.id}/analytics`}>Analytics</s-link>
                  <s-text>
                    {config.isActive ? "Published" : "Draft"} ·{" "}
                    {config._count.fields} field(s) ·{" "}
                    {(config.scope as { type?: string })?.type ?? "store_wide"}
                  </s-text>
                </s-stack>
                <s-paragraph>
                  <s-text>ID (for theme block): </s-text>
                  <code>{config.id}</code>
                </s-paragraph>
              </s-box>
            ))}
          </s-stack>
        )}
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
