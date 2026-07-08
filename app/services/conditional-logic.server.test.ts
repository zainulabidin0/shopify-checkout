import { describe, expect, it } from "vitest";
import { isFieldVisible, getVisibleFields } from "./conditional-logic.server";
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

describe("conditional logic", () => {
  it("hides field when trigger value does not match", () => {
    const trigger = baseField({ id: "t1", label: "Rush?", fieldType: "radio" });
    const target = baseField({
      id: "f1",
      label: "Rush note",
      fieldType: "short_text",
      conditionalLogic: { show_if_field_id: "t1", equals: "Yes" },
    });

    const map = new Map([["t1", "No"]]);
    expect(isFieldVisible(target, map)).toBe(false);
    expect(isFieldVisible(target, new Map([["t1", "Yes"]]))).toBe(true);
  });

  it("getVisibleFields excludes hidden required fields from validation set", () => {
    const trigger = baseField({ id: "t1", label: "Gift wrap?", fieldType: "checkbox" });
    const hidden = baseField({
      id: "f1",
      label: "Gift message",
      fieldType: "short_text",
      validationRules: { required: true },
      conditionalLogic: { show_if_field_id: "t1", equals: "true" },
    });

    const visible = getVisibleFields([trigger, hidden], [
      { form_field_id: "t1", value: "" },
    ]);

    expect(visible.map((f) => f.id)).toEqual(["t1"]);
  });
});
