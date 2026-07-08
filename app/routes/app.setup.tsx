import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { ensureShop } from "../services/shop.server";
import { getSetupStatus } from "../services/onboarding.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session);
  const appUrl = process.env.SHOPIFY_APP_URL ?? new URL(request.url).origin;

  const setup = await getSetupStatus(shop.id, session.shop, appUrl);
  return { setup, shop: session.shop };
};

export default function SetupPage() {
  const { setup } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Setup guide">
      <s-section heading="Quick start">
        <s-paragraph>
          This app replaces add-to-cart with a custom pre-checkout form. By default,{" "}
          <strong>Place order</strong> creates a pending/COD order in Shopify (no checkout
          redirect). Merchants can switch to <strong>Shopify checkout</strong> in the form
          builder. We never collect card data.
        </s-paragraph>

        <s-stack direction="block" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-heading>1. Starter form (auto-created)</s-heading>
            {setup.has_published_form ? (
              <s-paragraph>
                Published form: <strong>{setup.published_form_name}</strong>
                <br />
                Form config ID: <code>{setup.published_form_id}</code>
              </s-paragraph>
            ) : (
              <s-paragraph>
                No published form yet. Open <s-link href="/app/forms/new">Create form</s-link>{" "}
                or publish an existing draft.
              </s-paragraph>
            )}
          </s-box>

          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-heading>2. App API base URL</s-heading>
            {setup.app_api_base_url ? (
              <s-paragraph>
                Copy into the theme block setting <em>App API base URL</em>:
                <br />
                <code>{setup.app_api_base_url}</code>
              </s-paragraph>
            ) : (
              <s-paragraph>
                Run <code>shopify app dev</code> (or deploy) so the app URL is available.
              </s-paragraph>
            )}
          </s-box>

          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-heading>3. Add theme block to product page</s-heading>
            <s-paragraph>
              Open the theme editor, add the <strong>Custom Checkout Form</strong> block to
              your product template, and paste the form config ID and API URL above.
            </s-paragraph>
            <s-button href={setup.theme_editor_url} target="_blank">
              Open theme editor
            </s-button>
          </s-box>

          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-heading>4. Test order placement</s-heading>
            <s-paragraph>
              Submit the form on a product page. With <em>Place order (COD / pending)</em>,
              you should see a thank-you message and a new order in Shopify Admin. With{" "}
              <em>Shopify checkout</em>, you are redirected to hosted checkout for card payment.
            </s-paragraph>
          </s-box>
        </s-stack>

        {setup.setup_complete && (
          <s-banner tone="success">
            Setup looks complete. Visit a product page to test the form.
          </s-banner>
        )}
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
