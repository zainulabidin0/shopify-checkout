import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import { ensureShop } from "../services/shop.server";
import { getFormAnalytics } from "../services/form-analytics.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session);
  const formConfigId = params.form_config_id;

  if (!formConfigId) {
    return data(
      { error: { code: "validation_error", message: "Form config id required." } },
      { status: 400 },
    );
  }

  const config = await prisma.formConfig.findFirst({
    where: { id: formConfigId, shopId: shop.id },
  });

  if (!config) {
    return data(
      { error: { code: "not_found", message: "Form config not found." } },
      { status: 404 },
    );
  }

  const analytics = await getFormAnalytics(shop.id, formConfigId);
  return data({ form_config_id: formConfigId, analytics });
};
