import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useParams } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShop } from "../services/shop.server";
import { getFormAnalytics } from "../services/form-analytics.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session);

  const config = await prisma.formConfig.findFirst({
    where: { id: params.id, shopId: shop.id },
  });

  if (!config) {
    throw new Response("Not found", { status: 404 });
  }

  const analytics = await getFormAnalytics(shop.id, config.id);
  return { config, analytics };
};

export default function FormAnalyticsPage() {
  const { config, analytics } = useLoaderData<typeof loader>();
  const params = useParams();

  return (
    <s-page heading={`Analytics: ${config.name}`}>
      <s-button slot="primary-action" href={`/app/forms/${params.id}`}>
        Back to form
      </s-button>

      <s-section heading="Summary">
        <s-stack direction="inline" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Submissions</s-text>
            <s-heading>{analytics.summary.total_submissions}</s-heading>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Checkout started</s-text>
            <s-heading>{analytics.summary.checkout_started}</s-heading>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Paid orders</s-text>
            <s-heading>{analytics.summary.paid_orders}</s-heading>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-text>Completion rate</s-text>
            <s-heading>{analytics.summary.completion_rate_percent}%</s-heading>
          </s-box>
        </s-stack>
      </s-section>

      <s-section heading="Step funnel">
        {analytics.step_stats.length === 0 ? (
          <s-paragraph>No step data yet. Views are tracked on the storefront.</s-paragraph>
        ) : (
          <s-stack direction="block" gap="base">
            {analytics.step_stats.map((step) => (
              <s-box key={step.step_number} padding="base" borderWidth="base" borderRadius="base">
                <s-stack direction="inline" gap="base">
                  <s-text>Step {step.step_number}</s-text>
                  <s-text>{step.viewers} viewers</s-text>
                  <s-text>Drop-off {step.drop_off_percent}%</s-text>
                </s-stack>
              </s-box>
            ))}
          </s-stack>
        )}
      </s-section>

      <s-section heading="Field responses">
        {analytics.field_stats.length === 0 ? (
          <s-paragraph>No responses yet.</s-paragraph>
        ) : (
          <s-stack direction="block" gap="base">
            {analytics.field_stats.map((field) => (
              <s-box key={field.field_id} padding="base" borderWidth="base" borderRadius="base">
                <s-heading>{field.label}</s-heading>
                <s-text>
                  {field.response_count} response(s) · {field.field_type}
                </s-text>
                {field.top_answers.length > 0 && (
                  <s-stack direction="block" gap="base">
                    {field.top_answers.map((answer) => (
                      <s-text key={answer.value}>
                        {answer.value}: {answer.count} ({answer.percent}%)
                      </s-text>
                    ))}
                  </s-stack>
                )}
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
