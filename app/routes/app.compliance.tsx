import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { runComplianceAudit } from "../services/compliance.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  const audit = runComplianceAudit();
  return { audit };
};

export default function CompliancePage() {
  const { audit } = useLoaderData<typeof loader>();

  return (
    <s-page heading="App Store readiness">
      <s-section heading="Compliance checklist">
        <s-stack direction="inline" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Passed</s-text>
            <s-heading>{audit.summary.passed}</s-heading>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Failed</s-text>
            <s-heading>{audit.summary.failed}</s-heading>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Warnings</s-text>
            <s-heading>{audit.summary.warnings}</s-heading>
          </s-box>
        </s-stack>

        {audit.summary.ready_for_submission ? (
          <s-banner tone="success">All required checks passed.</s-banner>
        ) : (
          <s-banner tone="warning">Fix failed checks before submitting to the App Store.</s-banner>
        )}

        <s-stack direction="block" gap="base">
          {audit.checks.map((check) => (
            <s-box key={check.id} padding="base" borderWidth="base" borderRadius="base">
              <s-stack direction="inline" gap="base">
                <s-text>
                  {check.status === "pass" ? "✓" : check.status === "fail" ? "✗" : "!"}
                </s-text>
                <s-text>{check.label}</s-text>
              </s-stack>
              <s-paragraph>{check.detail}</s-paragraph>
            </s-box>
          ))}
        </s-stack>
      </s-section>

      <s-section heading="Listing requirements">
        <s-unordered-list>
          <s-list-item>Privacy policy URL: your production URL + /privacy</s-list-item>
          <s-list-item>Support email: set APP_SUPPORT_EMAIL in production env</s-list-item>
          <s-list-item>Listing copy: see submission/listing-copy.md in the repo</s-list-item>
          <s-list-item>Screenshots: form builder, analytics, storefront form, billing</s-list-item>
        </s-unordered-list>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
