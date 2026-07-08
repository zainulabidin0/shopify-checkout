import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, redirect, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShop } from "../services/shop.server";
import { getBillingStatus, canCreateForm } from "../services/billing.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  return null;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, billing } = await authenticate.admin(request);
  const shop = await ensureShop(session);
  const formData = await request.formData();
  const name = String(formData.get("name") ?? "").trim();

  if (!name) {
    throw new Response("Name is required", { status: 400 });
  }

  const billingStatus = await getBillingStatus(billing);
  const formCount = await prisma.formConfig.count({ where: { shopId: shop.id } });
  const gate = canCreateForm(formCount, billingStatus.has_active_payment);
  if (!gate.allowed) {
    throw new Response(gate.reason, { status: 403 });
  }

  const config = await prisma.formConfig.create({
    data: {
      shopId: shop.id,
      name,
      scope: { type: "store_wide" },
      themeJson: {
        primaryColor: "#008060",
        buttonText: "Continue to checkout",
      },
    },
  });

  return redirect(`/app/forms/${config.id}`);
};

export default function NewForm() {
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  return (
    <s-page heading="Create form config">
      <Form method="post">
        <s-section heading="Details">
          <s-stack direction="block" gap="base">
            <label>
              <s-text>Form name</s-text>
              <input name="name" required placeholder="e.g. Product page form" />
            </label>
            <s-button type="submit" {...(isSubmitting ? { loading: true } : {})}>
              Create and edit fields
            </s-button>
          </s-stack>
        </s-section>
      </Form>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
