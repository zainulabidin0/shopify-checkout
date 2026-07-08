import { data, type ActionFunctionArgs } from "react-router";
import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import { ensureShop } from "../services/shop.server";

export const action = async ({ request, params }: ActionFunctionArgs) => {
  if (request.method !== "POST") {
    return data({ error: { code: "method_not_allowed", message: "Use POST." } }, { status: 405 });
  }

  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session);

  const existing = await prisma.formConfig.findFirst({
    where: { id: params.id, shopId: shop.id },
  });

  if (!existing) {
    return data({ error: { code: "not_found", message: "Form config not found." } }, { status: 404 });
  }

  const updated = await prisma.formConfig.update({
    where: { id: existing.id },
    data: { isActive: true },
    include: { fields: true },
  });

  return data({ form_config: updated });
};
