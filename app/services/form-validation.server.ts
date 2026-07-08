import type { FormField } from "@prisma/client";
import type { FieldValidationError, StorefrontSubmitBody, ValidationRules } from "../types/form";
import { getVisibleFields } from "./conditional-logic.server";

const SHOPIFY_FILE_URL =
  /^https:\/\/(cdn\.shopify\.com|.*\.myshopify\.com)\/.+/i;

export function validateStorefrontSubmission(
  fields: FormField[],
  body: StorefrontSubmitBody,
): FieldValidationError[] {
  const errors: FieldValidationError[] = [];
  const visibleFields = getVisibleFields(fields, body.responses);
  const visibleIds = new Set(visibleFields.map((f) => f.id));
  const responseMap = new Map(
    body.responses.map((r) => [r.form_field_id, r.value]),
  );

  for (const field of visibleFields) {
    const rules = field.validationRules as ValidationRules;
    const value = (responseMap.get(field.id) ?? "").trim();

    if (field.fieldType === "file_upload") {
      if (rules.required && !value) {
        errors.push({
          form_field_id: field.id,
          message: `${field.label} is required.`,
        });
        continue;
      }
      if (value && !SHOPIFY_FILE_URL.test(value)) {
        errors.push({
          form_field_id: field.id,
          message: `${field.label} must be a valid uploaded file.`,
        });
      }
      continue;
    }

    if (rules.required && !value) {
      errors.push({
        form_field_id: field.id,
        message: `${field.label} is required.`,
      });
      continue;
    }

    if (!value) continue;

    if (rules.min_length != null && value.length < rules.min_length) {
      errors.push({
        form_field_id: field.id,
        message: `${field.label} must be at least ${rules.min_length} characters.`,
      });
    }

    if (rules.max_length != null && value.length > rules.max_length) {
      errors.push({
        form_field_id: field.id,
        message: `${field.label} must be at most ${rules.max_length} characters.`,
      });
    }

    if (rules.regex) {
      try {
        const re = new RegExp(rules.regex);
        if (!re.test(value)) {
          errors.push({
            form_field_id: field.id,
            message: `${field.label} format is invalid.`,
          });
        }
      } catch {
        // ignore invalid merchant regex
      }
    }

    if (field.fieldType === "quantity") {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 1) {
        errors.push({
          form_field_id: field.id,
          message: `${field.label} must be a positive number.`,
        });
      }
    }

    if (field.fieldType === "email") {
      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRe.test(value)) {
        errors.push({
          form_field_id: field.id,
          message: `${field.label} must be a valid email.`,
        });
      }
    }

    if (field.fieldType === "phone") {
      const digits = value.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15) {
        errors.push({
          form_field_id: field.id,
          message: `${field.label} must be a valid phone number.`,
        });
      }
    }
  }

  // Reject responses for hidden fields (tampering).
  for (const response of body.responses) {
    if (!visibleIds.has(response.form_field_id) && response.value.trim()) {
      const hidden = fields.find((f) => f.id === response.form_field_id);
      if (hidden) {
        errors.push({
          form_field_id: response.form_field_id,
          message: `${hidden.label} is not applicable for this submission.`,
        });
      }
    }
  }

  return errors;
}
