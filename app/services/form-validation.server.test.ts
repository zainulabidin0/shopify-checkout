import { describe, expect, it } from "vitest";
import { validateStorefrontSubmission } from "../services/form-validation.server";
import type { FormField } from "@prisma/client";

const baseField = (
  overrides: Partial<FormField> & Pick<FormField, "id" | "label" | "fieldType">,
): FormField => ({
  formConfigId: "fc-1",
  optionsJson: null,
  validationRules: {},
  conditionalLogic: null,
  stepNumber: 1,
  sortOrder: 0,
  ...overrides,
});

describe("validateStorefrontSubmission", () => {
  it("requires fields marked required", () => {
    const fields = [
      baseField({
        id: "f1",
        label: "Gift note",
        fieldType: "short_text",
        validationRules: { required: true },
      }),
    ];

    const errors = validateStorefrontSubmission(fields, {
      shop: "test.myshopify.com",
      form_config_id: "fc-1",
      cart: [{ variant_id: "gid://shopify/ProductVariant/1", quantity: 1 }],
      responses: [],
    });

    expect(errors).toHaveLength(1);
    expect(errors[0].form_field_id).toBe("f1");
  });

  it("skips hidden required fields", () => {
    const fields = [
      baseField({
        id: "t1",
        label: "Extra?",
        fieldType: "radio",
      }),
      baseField({
        id: "f1",
        label: "Extra detail",
        fieldType: "short_text",
        validationRules: { required: true },
        conditionalLogic: { show_if_field_id: "t1", equals: "Yes" },
      }),
    ];

    const errors = validateStorefrontSubmission(fields, {
      shop: "test.myshopify.com",
      form_config_id: "fc-1",
      cart: [{ variant_id: "gid://shopify/ProductVariant/1", quantity: 1 }],
      responses: [{ form_field_id: "t1", value: "No" }],
    });

    expect(errors).toHaveLength(0);
  });

  it("accepts file_upload with Shopify CDN URL", () => {
    const fields = [
      baseField({
        id: "f2",
        label: "Upload",
        fieldType: "file_upload",
        validationRules: { required: true },
      }),
    ];

    const errors = validateStorefrontSubmission(fields, {
      shop: "test.myshopify.com",
      form_config_id: "fc-1",
      cart: [{ variant_id: "gid://shopify/ProductVariant/1", quantity: 1 }],
      responses: [
        {
          form_field_id: "f2",
          value: "https://cdn.shopify.com/s/files/1/0001/0001/files/design.png",
        },
      ],
    });

    expect(errors).toHaveLength(0);
  });

  it("accepts email and phone formats", () => {
    const fields = [
      baseField({
        id: "e1",
        label: "Email",
        fieldType: "email",
        validationRules: { required: true },
      }),
      baseField({
        id: "p1",
        label: "Phone",
        fieldType: "phone",
        validationRules: { required: true },
      }),
    ];

    const ok = validateStorefrontSubmission(fields, {
      shop: "test.myshopify.com",
      form_config_id: "fc-1",
      cart: [{ variant_id: "gid://shopify/ProductVariant/1", quantity: 1 }],
      responses: [
        { form_field_id: "e1", value: "buyer@example.com" },
        { form_field_id: "p1", value: "+92 300 1234567" },
      ],
    });
    expect(ok).toHaveLength(0);

    const bad = validateStorefrontSubmission(fields, {
      shop: "test.myshopify.com",
      form_config_id: "fc-1",
      cart: [{ variant_id: "gid://shopify/ProductVariant/1", quantity: 1 }],
      responses: [
        { form_field_id: "e1", value: "not-an-email" },
        { form_field_id: "p1", value: "123" },
      ],
    });
    expect(bad).toHaveLength(2);
  });
});
