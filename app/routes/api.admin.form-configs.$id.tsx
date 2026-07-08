import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import { ensureShop } from "../services/shop.server";
import type { FieldType, FormScope, ThemeJson, ValidationRules } from "../types/form";

async function getShopFromAdmin(request: Request) {
  const { session } = await authenticate.admin(request);
  return ensureShop(session);
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const shop = await getShopFromAdmin(request);
  const config = await prisma.formConfig.findFirst({
    where: { id: params.id, shopId: shop.id },
    include: { fields: { orderBy: [{ stepNumber: "asc" }, { sortOrder: "asc" }] } },
  });

  if (!config) {
    return data({ error: { code: "not_found", message: "Form config not found." } }, { status: 404 });
  }

  return data({ form_config: config });
};

type PatchBody = {
  name?: string;
  scope?: FormScope;
  theme_json?: ThemeJson;
  is_active?: boolean;
  fields?: Array<{
    id?: string;
    field_type: FieldType;
    label: string;
    options_json?: unknown;
    validation_rules?: ValidationRules;
    step_number: number;
    sort_order: number;
  }>;
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  if (request.method !== "PATCH") {
    return data({ error: { code: "method_not_allowed", message: "Use PATCH." } }, { status: 405 });
  }

  const shop = await getShopFromAdmin(request);
  const existing = await prisma.formConfig.findFirst({
    where: { id: params.id, shopId: shop.id },
  });

  if (!existing) {
    return data({ error: { code: "not_found", message: "Form config not found." } }, { status: 404 });
  }

  const body = (await request.json()) as PatchBody;

  const updated = await prisma.$transaction(async (tx) => {
    if (body.fields) {
      await tx.formField.deleteMany({ where: { formConfigId: existing.id } });
      await tx.formField.createMany({
        data: body.fields.map((f) => ({
          formConfigId: existing.id,
          fieldType: f.field_type,
          label: f.label,
          optionsJson: f.options_json as object | undefined,
          validationRules: (f.validation_rules ?? {}) as object,
          stepNumber: f.step_number,
          sortOrder: f.sort_order,
        })),
      });
    }

    return tx.formConfig.update({
      where: { id: existing.id },
      data: {
        name: body.name?.trim() ?? undefined,
        scope: body.scope ? (body.scope as object) : undefined,
        themeJson: body.theme_json ? (body.theme_json as object) : undefined,
        isActive: body.is_active ?? undefined,
      },
      include: { fields: { orderBy: [{ stepNumber: "asc" }, { sortOrder: "asc" }] } },
    });
  });

  return data({ form_config: updated });
};
