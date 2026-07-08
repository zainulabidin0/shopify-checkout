import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import { ensureShop } from "../services/shop.server";
import type { FieldType, FormScope, ThemeJson, ValidationRules } from "../types/form";

async function getShopFromAdmin(request: Request) {
  const { session } = await authenticate.admin(request);
  return ensureShop(session);
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const shop = await getShopFromAdmin(request);
  const configs = await prisma.formConfig.findMany({
    where: { shopId: shop.id },
    include: { fields: { orderBy: [{ stepNumber: "asc" }, { sortOrder: "asc" }] } },
    orderBy: { updatedAt: "desc" },
  });
  return data({ form_configs: configs });
};

type CreateBody = {
  name: string;
  scope?: FormScope;
  theme_json?: ThemeJson;
  fields?: Array<{
    field_type: FieldType;
    label: string;
    options_json?: unknown;
    validation_rules?: ValidationRules;
    step_number: number;
    sort_order: number;
  }>;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  if (request.method !== "POST") {
    return data({ error: { code: "method_not_allowed", message: "Use POST." } }, { status: 405 });
  }

  const shop = await getShopFromAdmin(request);
  const body = (await request.json()) as CreateBody;

  if (!body.name?.trim()) {
    return data(
      { error: { code: "validation_error", message: "Name is required." } },
      { status: 400 },
    );
  }

  const config = await prisma.formConfig.create({
    data: {
      shopId: shop.id,
      name: body.name.trim(),
      scope: (body.scope ?? { type: "store_wide" }) as object,
      themeJson: (body.theme_json ?? {
        primaryColor: "#008060",
        buttonText: "Continue to checkout",
      }) as object,
      fields: body.fields?.length
        ? {
            create: body.fields.map((f) => ({
              fieldType: f.field_type,
              label: f.label,
              optionsJson: f.options_json as object | undefined,
              validationRules: (f.validation_rules ?? {}) as object,
              stepNumber: f.step_number,
              sortOrder: f.sort_order,
            })),
          }
        : undefined,
    },
    include: { fields: true },
  });

  return data({ form_config: config }, { status: 201 });
};
