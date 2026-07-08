import type { FormField } from "@prisma/client";
import type { ConditionalLogic } from "../types/form";

export function isFieldVisible(
  field: FormField,
  responseMap: Map<string, string>,
): boolean {
  const logic = field.conditionalLogic as ConditionalLogic | null;
  if (!logic?.show_if_field_id) return true;

  const triggerValue = (responseMap.get(logic.show_if_field_id) ?? "").trim();
  return triggerValue === String(logic.equals ?? "");
}

export function getVisibleFields(
  fields: FormField[],
  responses: Array<{ form_field_id: string; value: string }>,
): FormField[] {
  const responseMap = new Map(
    responses.map((r) => [r.form_field_id, r.value]),
  );

  let visible = fields.filter((f) => isFieldVisible(f, responseMap));
  let prevCount = -1;

  // Re-evaluate until stable (hidden fields may affect other conditionals).
  while (visible.length !== prevCount) {
    prevCount = visible.length;
    const visibleIds = new Set(visible.map((f) => f.id));
    const scopedMap = new Map(
      [...responseMap.entries()].filter(([id]) => visibleIds.has(id)),
    );
    visible = fields.filter((f) => isFieldVisible(f, scopedMap));
  }

  return visible;
}
