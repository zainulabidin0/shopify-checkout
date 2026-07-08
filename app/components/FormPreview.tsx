import { useMemo, useState } from "react";
import type { FieldType } from "../types/form";

export type PreviewField = {
  field_type: FieldType;
  label: string;
  step_number: number;
  required: boolean;
  options: string;
  conditional_field_index: number | null;
  conditional_equals: string;
};

type Props = {
  name: string;
  buttonText: string;
  primaryColor: string;
  fields: PreviewField[];
  activeStep: number;
  whatsappEnabled?: boolean;
  whatsappButtonText?: string;
  language?: "en" | "ur";
  buttonSize?: "sm" | "md" | "lg" | "custom";
  buttonShape?: "square" | "rounded" | "pill";
  buttonCustomHeight?: number;
  buttonCustomFontSize?: number;
  buttonCustomPaddingX?: number;
};

function isVisible(
  field: PreviewField,
  fieldIndex: number,
  fields: PreviewField[],
  values: Record<number, string>,
): boolean {
  if (field.conditional_field_index == null) return true;
  const trigger = fields[field.conditional_field_index];
  if (!trigger) return true;
  return (values[field.conditional_field_index] ?? "") === field.conditional_equals;
}

export function FormPreview({
  name,
  buttonText,
  primaryColor,
  fields,
  activeStep,
  whatsappEnabled = false,
  whatsappButtonText = "Chat on WhatsApp",
  language = "en",
  buttonSize = "md",
  buttonShape = "rounded",
  buttonCustomHeight = 50,
  buttonCustomFontSize = 16,
  buttonCustomPaddingX = 24,
}: Props) {
  const labels =
    language === "ur"
      ? { next: "اگلا", whatsapp: whatsappButtonText || "واٹس ایپ پر رابطہ کریں" }
      : { next: "Next", whatsapp: whatsappButtonText || "Chat on WhatsApp" };
  const [values, setValues] = useState<Record<number, string>>({});
  const steps = [...new Set(fields.map((f) => f.step_number))].sort(
    (a, b) => a - b,
  );
  const step = steps.includes(activeStep) ? activeStep : steps[0] ?? 1;
  const stepIndex = Math.max(0, steps.indexOf(step));
  const progress =
    steps.length > 0 ? ((stepIndex + 1) / steps.length) * 100 : 0;

  const stepFields = useMemo(
    () =>
      fields
        .map((f, index) => ({ ...f, index }))
        .filter((f) => f.step_number === step)
        .filter((f) => isVisible(f, f.index, fields, values)),
    [fields, step, values],
  );

  const previewRadius =
    buttonShape === "pill" ? 999 : buttonShape === "square" ? 10 : 18;
  const previewPadding =
    buttonSize === "custom"
      ? `${Math.max(8, Math.round(buttonCustomHeight * 0.28))}px ${buttonCustomPaddingX}px`
      : buttonSize === "sm"
        ? "0.55rem 0.85rem"
        : buttonSize === "lg"
          ? "0.95rem 1.2rem"
          : "0.75rem 1rem";
  const previewFontSize =
    buttonSize === "custom" ? `${buttonCustomFontSize}px` : undefined;
  const previewMinHeight =
    buttonSize === "custom" ? `${buttonCustomHeight}px` : undefined;

  return (
    <div className="fb-preview-box" style={{ ["--preview-primary" as string]: primaryColor }}>
      <div style={{ fontWeight: 700, marginBottom: "0.5rem" }}>{name || "Form preview"}</div>
      <div className="fb-preview-progress">
        <div className="fb-preview-progress-bar" style={{ width: `${progress}%` }} />
      </div>
      <div style={{ fontSize: "0.8rem", opacity: 0.75, marginBottom: "0.75rem" }}>
        Step {stepIndex + 1} of {steps.length || 1}
      </div>
      {stepFields.length === 0 ? (
        <p style={{ fontSize: "0.85rem", opacity: 0.7 }}>Add fields to this step.</p>
      ) : (
        stepFields.map((field) => (
          <div key={field.index} style={{ marginBottom: "0.75rem" }}>
            <label className="fb-label">
              {field.label}
              {field.required ? " *" : ""}
            </label>
            <PreviewControl
              field={field}
              value={values[field.index] ?? ""}
              onChange={(value) =>
                setValues((prev) => ({ ...prev, [field.index]: value }))
              }
            />
          </div>
        ))
      )}
      <button
        type="button"
        style={{
          background: primaryColor,
          color: "#fff",
          border: "none",
          borderRadius: previewRadius,
          padding: previewPadding,
          minHeight: previewMinHeight,
          fontSize: previewFontSize,
          width: "100%",
          marginTop: "0.5rem",
        }}
      >
        {stepIndex < steps.length - 1 ? labels.next : buttonText}
      </button>
      {whatsappEnabled && stepIndex === steps.length - 1 ? (
        <button
          type="button"
          style={{
            background: "#25d366",
            color: "#fff",
            border: "none",
            borderRadius: previewRadius,
            padding: previewPadding,
            minHeight: previewMinHeight,
            fontSize: previewFontSize,
            width: "100%",
            marginTop: "0.5rem",
          }}
        >
          {labels.whatsapp}
        </button>
      ) : null}
    </div>
  );
}

function PreviewControl({
  field,
  value,
  onChange,
}: {
  field: PreviewField;
  value: string;
  onChange: (value: string) => void;
}) {
  const opts = field.options
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  switch (field.field_type) {
    case "email":
      return (
        <input
          type="email"
          className="fb-input"
          placeholder="name@example.com"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "phone":
      return (
        <input
          type="tel"
          className="fb-input"
          placeholder="+92 300 1234567"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "full_name":
      return (
        <input
          type="text"
          className="fb-input"
          placeholder="Full name"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "address":
      return (
        <textarea
          className="fb-input"
          rows={2}
          placeholder="Street address"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "city":
      return (
        <input
          type="text"
          className="fb-input"
          placeholder="City"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "postal_code":
      return (
        <input
          type="text"
          className="fb-input"
          placeholder="Postal code"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "country":
      return (
        <input
          type="text"
          className="fb-input"
          placeholder="PK"
          value={value || "PK"}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "long_text":
      return (
        <textarea
          className="fb-input"
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "dropdown":
      return (
        <select
          className="fb-select"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select…</option>
          {opts.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    case "radio":
      return (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {opts.map((o) => (
            <button
              key={o}
              type="button"
              className="fb-palette-btn"
              style={{
                borderColor: value === o ? "var(--preview-primary, #008060)" : undefined,
                background: value === o ? "color-mix(in srgb, var(--preview-primary, #008060) 12%, white)" : undefined,
              }}
              onClick={() => onChange(o)}
            >
              {o}
            </button>
          ))}
        </div>
      );
    case "checkbox":
      return (
        <input
          type="checkbox"
          checked={value === "true"}
          onChange={(e) => onChange(e.target.checked ? "true" : "")}
        />
      );
    case "date":
      return (
        <input
          type="date"
          className="fb-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "quantity":
      return (
        <input
          type="number"
          className="fb-input"
          value={value || "1"}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "file_upload":
      return <input type="file" className="fb-input" disabled />;
    default:
      return (
        <input
          type="text"
          className="fb-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}
