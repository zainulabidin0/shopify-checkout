import prisma from "../db.server";

const STARTER_FORM_NAME = "Getting started form";
const THEME_EXTENSION_UID = "4957a21c-9feb-a190-fe0f-b377c8ba4d9ffbf17378";

export async function ensureStarterForm(shopId: string) {
  const existing = await prisma.formConfig.count({ where: { shopId } });
  if (existing > 0) return null;

  return prisma.formConfig.create({
    data: {
      shopId,
      name: STARTER_FORM_NAME,
      scope: { type: "store_wide" },
      themeJson: {
        primaryColor: "#008060",
        buttonText: "Place order",
        buyNowText: "Buy Now",
        completionMode: "direct_order",
      },
      isActive: true,
      fields: {
        create: [
          {
            fieldType: "full_name",
            label: "Full name",
            stepNumber: 1,
            sortOrder: 0,
            validationRules: { required: true },
          },
          {
            fieldType: "email",
            label: "Email",
            stepNumber: 1,
            sortOrder: 1,
            validationRules: { required: true },
          },
          {
            fieldType: "phone",
            label: "Phone number",
            stepNumber: 1,
            sortOrder: 2,
            validationRules: { required: true },
          },
          {
            fieldType: "address",
            label: "Address",
            stepNumber: 2,
            sortOrder: 0,
            validationRules: { required: true },
          },
          {
            fieldType: "city",
            label: "City",
            stepNumber: 2,
            sortOrder: 1,
            validationRules: { required: true },
          },
          {
            fieldType: "postal_code",
            label: "Postal code",
            stepNumber: 2,
            sortOrder: 2,
            validationRules: { required: false },
          },
          {
            fieldType: "country",
            label: "Country code",
            stepNumber: 2,
            sortOrder: 3,
            validationRules: { required: true },
          },
          {
            fieldType: "quantity",
            label: "Quantity",
            stepNumber: 3,
            sortOrder: 0,
            validationRules: { required: true },
          },
          {
            fieldType: "radio",
            label: "Payment",
            stepNumber: 3,
            sortOrder: 1,
            optionsJson: { options: ["Cash on delivery"] },
            validationRules: { required: true },
          },
        ],
      },
    },
    include: { fields: true },
  });
}

export function buildThemeEditorUrl(shopDomain: string) {
  const handle = shopDomain.replace(".myshopify.com", "");
  return `https://admin.shopify.com/store/${handle}/themes/current/editor?template=product&addAppBlockId=${THEME_EXTENSION_UID}/custom_form&context=apps`;
}

export async function getSetupStatus(shopId: string, shopDomain: string, appUrl: string) {
  const [formCount, publishedForm] = await Promise.all([
    prisma.formConfig.count({ where: { shopId } }),
    prisma.formConfig.findFirst({
      where: { shopId, isActive: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const apiBase = appUrl.replace(/\/$/, "");

  return {
    form_count: formCount,
    has_published_form: Boolean(publishedForm),
    published_form_id: publishedForm?.id ?? null,
    published_form_name: publishedForm?.name ?? null,
    app_api_base_url: apiBase || null,
    theme_editor_url: buildThemeEditorUrl(shopDomain),
    setup_complete: Boolean(publishedForm && apiBase),
  };
}
