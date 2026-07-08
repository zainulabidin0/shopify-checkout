import type { LoaderFunctionArgs } from "react-router";

const SUPPORT_EMAIL =
  process.env.APP_SUPPORT_EMAIL?.trim() || "support@example.com";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Privacy Policy — Custom Checkout Form &amp; Analytics</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 48rem; margin: 2rem auto; padding: 0 1rem; line-height: 1.6; color: #1a1a1a; }
    h1 { font-size: 1.75rem; }
    h2 { font-size: 1.15rem; margin-top: 1.5rem; }
  </style>
</head>
<body>
  <h1>Privacy Policy</h1>
  <p><strong>Custom Checkout Form &amp; Inventory Analytics</strong> (“the App”)</p>
  <p>Last updated: ${new Date().toISOString().slice(0, 10)}</p>

  <h2>What we collect</h2>
  <ul>
    <li>Shop domain and OAuth tokens to operate the app on your store.</li>
    <li>Form configurations and customer-submitted form responses (e.g. delivery notes).</li>
    <li>Order and inventory data synced via Shopify webhooks for analytics.</li>
    <li>Anonymous form step analytics (session IDs, no personal identification).</li>
  </ul>

  <h2>What we do not collect</h2>
  <ul>
    <li>Payment card numbers or payment credentials — checkout and payment are handled entirely by Shopify.</li>
  </ul>

  <h2>How we use data</h2>
  <p>Data is used to provide form building, checkout handoff, inventory/sales dashboards, and app billing. Data is isolated per shop.</p>

  <h2>Data retention &amp; GDPR</h2>
  <p>We respond to Shopify mandatory webhooks: <code>customers/data_request</code>, <code>customers/redact</code>, and <code>shop/redact</code>. On uninstall, the shop is marked inactive; data is deleted per <code>shop/redact</code> or our retention policy.</p>

  <h2>Contact</h2>
  <p>Questions: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
