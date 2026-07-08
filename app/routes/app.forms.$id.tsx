import { useEffect, useMemo, useState } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShop } from "../services/shop.server";
import { FIELD_TYPE_META, FIELD_TYPES, type FieldType, type FormScope } from "../types/form";
import { FormPreview } from "../components/FormPreview";
import formBuilderStyles from "../styles/form-builder.css?url";

export const links = () => [{ rel: "stylesheet", href: formBuilderStyles }];

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session);

  const config = await prisma.formConfig.findFirst({
    where: { id: params.id, shopId: shop.id },
    include: { fields: { orderBy: [{ stepNumber: "asc" }, { sortOrder: "asc" }] } },
  });

  if (!config) {
    throw new Response("Not found", { status: 404 });
  }

  return { config };
};

type FieldDraft = {
  id?: string;
  field_type: FieldType;
  label: string;
  step_number: number;
  sort_order: number;
  required: boolean;
  options: string;
  conditional_field_index: number | null;
  conditional_equals: string;
  max_file_size_mb: number;
  allowed_file_types: string;
};

function buildValidationRules(f: FieldDraft): Record<string, string | number | boolean | string[]> {
  const rules: Record<string, string | number | boolean | string[]> = {
    required: f.required,
  };
  if (f.field_type === "file_upload") {
    rules.max_file_size_mb = f.max_file_size_mb || 10;
    rules.allowed_file_types = f.allowed_file_types
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return rules;
}

function buildScope(scopeType: string, scopeIds: string): FormScope {
  const ids = scopeIds
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (scopeType === "product") return { type: "product", ids };
  if (scopeType === "collection") return { type: "collection", ids };
  return { type: "store_wide" };
}

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session);
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "save");

  const existing = await prisma.formConfig.findFirst({
    where: { id: params.id, shopId: shop.id },
  });
  if (!existing) {
    throw new Response("Not found", { status: 404 });
  }

  if (intent === "publish") {
    await prisma.formConfig.update({
      where: { id: existing.id },
      data: { isActive: true },
    });
    return { ok: true, published: true };
  }

  const name = String(formData.get("name") ?? existing.name).trim();
  const buttonText = String(formData.get("buttonText") ?? "Place order");
  const buyNowText = String(formData.get("buyNowText") ?? "Buy Now");
  const completionMode = String(formData.get("completionMode") ?? "direct_order");
  const primaryColor = String(formData.get("primaryColor") ?? "#008060");
  const language = String(formData.get("language") ?? "en") === "ur" ? "ur" : "en";
  const buttonSize = ["sm", "lg", "custom"].includes(String(formData.get("buttonSize") ?? "md"))
    ? String(formData.get("buttonSize"))
    : "md";
  const buttonShape = ["square", "pill"].includes(String(formData.get("buttonShape") ?? "rounded"))
    ? String(formData.get("buttonShape"))
    : "rounded";
  const buttonCustomHeight = Number(formData.get("buttonCustomHeight") ?? 50) || 50;
  const buttonCustomFontSize = Number(formData.get("buttonCustomFontSize") ?? 16) || 16;
  const buttonCustomPaddingX = Number(formData.get("buttonCustomPaddingX") ?? 24) || 24;
  const whatsappEnabled = String(formData.get("whatsappEnabled") ?? "") === "true";
  const whatsappNumber = String(formData.get("whatsappNumber") ?? "").trim();
  const whatsappButtonText = String(formData.get("whatsappButtonText") ?? "Chat on WhatsApp").trim();
  const whatsappMessage = String(formData.get("whatsappMessage") ?? "").trim();
  const scopeType = String(formData.get("scopeType") ?? "store_wide");
  const scopeIds = String(formData.get("scopeIds") ?? "");
  const fieldsJson = String(formData.get("fieldsJson") ?? "[]");
  const fields = JSON.parse(fieldsJson) as FieldDraft[];

  await prisma.$transaction(async (tx) => {
    const keptIds = fields.map((f) => f.id).filter(Boolean) as string[];
    await tx.formField.deleteMany({
      where: {
        formConfigId: existing.id,
        ...(keptIds.length ? { id: { notIn: keptIds } } : {}),
      },
    });

    const idByIndex: string[] = [];

    for (let index = 0; index < fields.length; index++) {
      const f = fields[index];
      const data = {
        fieldType: f.field_type,
        label: f.label,
        stepNumber: f.step_number,
        sortOrder: f.sort_order ?? index,
        optionsJson:
          f.field_type === "dropdown" || f.field_type === "radio"
            ? { options: f.options.split(",").map((o) => o.trim()).filter(Boolean) }
            : undefined,
        validationRules: buildValidationRules(f),
        conditionalLogic: undefined,
      };

      if (f.id) {
        await tx.formField.update({ where: { id: f.id }, data });
        idByIndex[index] = f.id;
      } else {
        const created = await tx.formField.create({
          data: { ...data, formConfigId: existing.id },
        });
        idByIndex[index] = created.id;
      }
    }

    for (let index = 0; index < fields.length; index++) {
      const f = fields[index];
      if (f.conditional_field_index == null || f.conditional_field_index < 0) continue;
      const triggerId = idByIndex[f.conditional_field_index];
      if (!triggerId) continue;
      await tx.formField.update({
        where: { id: idByIndex[index] },
        data: {
          conditionalLogic: {
            show_if_field_id: triggerId,
            equals: f.conditional_equals,
          },
        },
      });
    }

    await tx.formConfig.update({
      where: { id: existing.id },
      data: {
        name,
        scope: buildScope(scopeType, scopeIds),
        themeJson: {
          primaryColor,
          buttonText,
          buyNowText,
          completionMode:
            completionMode === "checkout" ? "checkout" : "direct_order",
          language,
          buttonSize,
          buttonShape,
          buttonCustomHeight,
          buttonCustomFontSize,
          buttonCustomPaddingX,
          whatsappEnabled,
          whatsappNumber,
          whatsappButtonText,
          whatsappMessage,
        },
      },
    });
  });

  return { ok: true };
};

function toDrafts(
  fields: Array<{
    id: string;
    fieldType: string;
    label: string;
    stepNumber: number;
    sortOrder: number;
    validationRules: unknown;
    optionsJson: unknown;
    conditionalLogic: unknown;
  }>,
): FieldDraft[] {
  const drafts = fields.map((f) => {
    const rules = f.validationRules as {
      required?: boolean;
      max_file_size_mb?: number;
      allowed_file_types?: string[];
    };
    const logic = f.conditionalLogic as {
      show_if_field_id?: string;
      equals?: string;
    } | null;

    return {
      id: f.id,
      field_type: f.fieldType as FieldType,
      label: f.label,
      step_number: f.stepNumber,
      sort_order: f.sortOrder,
      required: Boolean(rules?.required),
      options:
        f.optionsJson && typeof f.optionsJson === "object" && "options" in f.optionsJson
          ? ((f.optionsJson as { options: string[] }).options ?? []).join(", ")
          : "",
      conditional_field_index: null as number | null,
      conditional_equals: logic?.equals ?? "",
      max_file_size_mb: rules?.max_file_size_mb ?? 10,
      allowed_file_types: (rules?.allowed_file_types ?? []).join(", "),
    };
  });

  const idToIndex = new Map(fields.map((f, i) => [f.id, i]));
  return drafts.map((d, index) => {
    const logic = fields[index].conditionalLogic as {
      show_if_field_id?: string;
    } | null;
    const triggerIndex =
      logic?.show_if_field_id != null
        ? idToIndex.get(logic.show_if_field_id) ?? null
        : null;
    return { ...d, conditional_field_index: triggerIndex };
  });
}

export default function EditForm() {
  const { config } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const theme = config.themeJson as {
    primaryColor?: string;
    buttonText?: string;
    buyNowText?: string;
    completionMode?: "checkout" | "direct_order";
    language?: "en" | "ur";
    buttonSize?: "sm" | "md" | "lg" | "custom";
    buttonShape?: "square" | "rounded" | "pill";
    buttonCustomHeight?: number;
    buttonCustomFontSize?: number;
    buttonCustomPaddingX?: number;
    whatsappEnabled?: boolean;
    whatsappNumber?: string;
    whatsappButtonText?: string;
    whatsappMessage?: string;
  };
  const scope = config.scope as FormScope;

  const [name, setName] = useState(config.name);
  const [buttonText, setButtonText] = useState(theme.buttonText ?? "Place order");
  const [buyNowText, setBuyNowText] = useState(theme.buyNowText ?? "Buy Now");
  const [completionMode, setCompletionMode] = useState<"checkout" | "direct_order">(
    theme.completionMode ?? "direct_order",
  );
  const [primaryColor, setPrimaryColor] = useState(theme.primaryColor ?? "#008060");
  const [language, setLanguage] = useState<"en" | "ur">(theme.language === "ur" ? "ur" : "en");
  const [buttonSize, setButtonSize] = useState<"sm" | "md" | "lg" | "custom">(
    theme.buttonSize ?? "md",
  );
  const [buttonShape, setButtonShape] = useState<"square" | "rounded" | "pill">(
    theme.buttonShape ?? "rounded",
  );
  const [buttonCustomHeight, setButtonCustomHeight] = useState(theme.buttonCustomHeight ?? 50);
  const [buttonCustomFontSize, setButtonCustomFontSize] = useState(
    theme.buttonCustomFontSize ?? 16,
  );
  const [buttonCustomPaddingX, setButtonCustomPaddingX] = useState(
    theme.buttonCustomPaddingX ?? 24,
  );
  const [whatsappEnabled, setWhatsappEnabled] = useState(Boolean(theme.whatsappEnabled));
  const [whatsappNumber, setWhatsappNumber] = useState(theme.whatsappNumber ?? "");
  const [whatsappButtonText, setWhatsappButtonText] = useState(
    theme.whatsappButtonText ?? "Chat on WhatsApp",
  );
  const [whatsappMessage, setWhatsappMessage] = useState(theme.whatsappMessage ?? "");
  const [scopeType, setScopeType] = useState<FormScope["type"]>(scope.type ?? "store_wide");
  const [scopeIds, setScopeIds] = useState(
    "ids" in scope && scope.ids ? scope.ids.join(", ") : "",
  );
  const [fields, setFields] = useState<FieldDraft[]>(() => toDrafts(config.fields));
  const [activeStep, setActiveStep] = useState(1);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const steps = useMemo(
    () => [...new Set(fields.map((f) => f.step_number))].sort((a, b) => a - b),
    [fields],
  );

  useEffect(() => {
    if (!steps.includes(activeStep) && steps.length) {
      setActiveStep(steps[0]);
    }
  }, [steps, activeStep]);

  const isBusy = fetcher.state !== "idle";

  useEffect(() => {
    if (fetcher.data?.published) shopify.toast.show("Form published");
    else if (fetcher.data?.ok) shopify.toast.show("Form saved");
  }, [fetcher.data, shopify]);

  const submit = (intent: "save" | "publish") => {
    fetcher.submit(
      {
        intent,
        name,
        buttonText,
        buyNowText,
        completionMode,
        primaryColor,
        language,
        buttonSize,
        buttonShape,
        buttonCustomHeight: String(buttonCustomHeight),
        buttonCustomFontSize: String(buttonCustomFontSize),
        buttonCustomPaddingX: String(buttonCustomPaddingX),
        whatsappEnabled: whatsappEnabled ? "true" : "false",
        whatsappNumber,
        whatsappButtonText,
        whatsappMessage,
        scopeType,
        scopeIds,
        fieldsJson: JSON.stringify(fields),
      },
      { method: "post" },
    );
  };

  const addStep = () => {
    const next = steps.length ? Math.max(...steps) + 1 : 1;
    setActiveStep(next);
  };

  const addField = (type: FieldType = "short_text") => {
    setFields((prev) => [
      ...prev,
      {
        field_type: type,
        label: FIELD_TYPE_META[type].label,
        step_number: activeStep,
        sort_order: prev.filter((f) => f.step_number === activeStep).length,
        required: false,
        options: type === "dropdown" ? "Option A, Option B" : "",
        conditional_field_index: null,
        conditional_equals: "",
        max_file_size_mb: 10,
        allowed_file_types: "image/jpeg, image/png, application/pdf",
      },
    ]);
  };

  const moveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    const next = [...fields];
    [next[index], next[target]] = [next[target], next[index]];
    setFields(next.map((f, i) => ({ ...f, sort_order: i })));
    setSelectedIndex(target);
  };

  const stepFields = fields
    .map((f, index) => ({ ...f, index }))
    .filter((f) => f.step_number === activeStep);

  return (
    <s-page heading={`Design: ${config.name}`}>
      <s-button
        slot="secondary-actions"
        href={`/app/forms/${config.id}/analytics`}
      >
        View analytics
      </s-button>
      <s-button
        slot="primary-action"
        onClick={() => submit("publish")}
        {...(isBusy ? { loading: true } : {})}
      >
        Publish form
      </s-button>

      <s-section>
        <s-stack direction="inline" gap="base">
          <span className={`fb-status-badge ${config.isActive ? "published" : "draft"}`}>
            {config.isActive ? "Published" : "Draft"}
          </span>
          <s-text>Theme block ID: </s-text>
          <code>{config.id}</code>
        </s-stack>
      </s-section>

      <div className="fb-layout">
        <div>
          <div className="fb-panel">
            <s-heading>Form settings</s-heading>
            <div style={{ marginTop: "0.75rem" }}>
              <label className="fb-label">Name</label>
              <input className="fb-input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div style={{ marginTop: "0.75rem" }}>
              <label className="fb-label">After Place order</label>
              <select
                className="fb-select"
                value={completionMode}
                onChange={(e) =>
                  setCompletionMode(e.target.value as "checkout" | "direct_order")
                }
              >
                <option value="direct_order">
                  Place order now (COD / pending payment — no Shopify Checkout page)
                </option>
                <option value="checkout">
                  Send to Shopify Checkout (card / wallets)
                </option>
              </select>
            </div>
            <div style={{ marginTop: "0.75rem" }}>
              <label className="fb-label">Buy Now button text</label>
              <input
                className="fb-input"
                value={buyNowText}
                onChange={(e) => setBuyNowText(e.target.value)}
              />
            </div>
            <div style={{ marginTop: "0.75rem" }}>
              <label className="fb-label">Submit button text</label>
              <input className="fb-input" value={buttonText} onChange={(e) => setButtonText(e.target.value)} />
            </div>
            <div style={{ marginTop: "0.75rem" }}>
              <label className="fb-label">Primary color</label>
              <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} />
            </div>
            <div style={{ marginTop: "0.75rem" }}>
              <label className="fb-label">Language</label>
              <select
                className="fb-select"
                value={language}
                onChange={(e) => setLanguage(e.target.value === "ur" ? "ur" : "en")}
              >
                <option value="en">English</option>
                <option value="ur">Urdu</option>
              </select>
            </div>
            <div style={{ marginTop: "0.75rem" }}>
              <label className="fb-label">Button size</label>
              <select
                className="fb-select"
                value={buttonSize}
                onChange={(e) =>
                  setButtonSize(e.target.value as "sm" | "md" | "lg" | "custom")
                }
              >
                <option value="sm">Small</option>
                <option value="md">Medium</option>
                <option value="lg">Large</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            {buttonSize === "custom" && (
              <>
                <div style={{ marginTop: "0.75rem" }}>
                  <label className="fb-label">Custom height (px)</label>
                  <input
                    type="number"
                    className="fb-input"
                    min={36}
                    max={80}
                    value={buttonCustomHeight}
                    onChange={(e) => setButtonCustomHeight(Number(e.target.value) || 50)}
                  />
                </div>
                <div style={{ marginTop: "0.75rem" }}>
                  <label className="fb-label">Custom font size (px)</label>
                  <input
                    type="number"
                    className="fb-input"
                    min={12}
                    max={24}
                    value={buttonCustomFontSize}
                    onChange={(e) => setButtonCustomFontSize(Number(e.target.value) || 16)}
                  />
                </div>
                <div style={{ marginTop: "0.75rem" }}>
                  <label className="fb-label">Custom horizontal padding (px)</label>
                  <input
                    type="number"
                    className="fb-input"
                    min={8}
                    max={48}
                    value={buttonCustomPaddingX}
                    onChange={(e) => setButtonCustomPaddingX(Number(e.target.value) || 24)}
                  />
                </div>
              </>
            )}
            <div style={{ marginTop: "0.75rem" }}>
              <label className="fb-label">Button shape</label>
              <select
                className="fb-select"
                value={buttonShape}
                onChange={(e) =>
                  setButtonShape(e.target.value as "square" | "rounded" | "pill")
                }
              >
                <option value="rounded">Rounded</option>
                <option value="pill">Pill</option>
                <option value="square">Square</option>
              </select>
            </div>
            <div style={{ marginTop: "0.75rem" }}>
              <label style={{ display: "block" }}>
                <input
                  type="checkbox"
                  checked={whatsappEnabled}
                  onChange={(e) => setWhatsappEnabled(e.target.checked)}
                />{" "}
                Show WhatsApp button after order placement
              </label>
            </div>
            {whatsappEnabled && (
              <>
                <div style={{ marginTop: "0.75rem" }}>
                  <label className="fb-label">WhatsApp number</label>
                  <input
                    className="fb-input"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="e.g. 923001234567"
                  />
                </div>
                <div style={{ marginTop: "0.75rem" }}>
                  <label className="fb-label">WhatsApp button text</label>
                  <input
                    className="fb-input"
                    value={whatsappButtonText}
                    onChange={(e) => setWhatsappButtonText(e.target.value)}
                  />
                </div>
                <div style={{ marginTop: "0.75rem" }}>
                  <label className="fb-label">WhatsApp prefilled message</label>
                  <textarea
                    className="fb-input"
                    value={whatsappMessage}
                    onChange={(e) => setWhatsappMessage(e.target.value)}
                    placeholder="Use {{order_name}} to include the order number."
                    rows={3}
                  />
                </div>
              </>
            )}
            <div style={{ marginTop: "0.75rem" }}>
              <label className="fb-label">Form scope</label>
              <select
                className="fb-select"
                value={scopeType}
                onChange={(e) => setScopeType(e.target.value as FormScope["type"])}
              >
                <option value="store_wide">Store-wide</option>
                <option value="collection">Specific collections</option>
                <option value="product">Specific products</option>
              </select>
            </div>
            {scopeType !== "store_wide" && (
              <div style={{ marginTop: "0.75rem" }}>
                <label className="fb-label">
                  {scopeType === "product" ? "Product IDs" : "Collection IDs"} (comma-separated)
                </label>
                <input
                  className="fb-input"
                  value={scopeIds}
                  onChange={(e) => setScopeIds(e.target.value)}
                  placeholder="e.g. 123456789, 987654321"
                />
              </div>
            )}
          </div>

          <div className="fb-panel" style={{ marginTop: "1rem" }}>
            <s-heading>Steps</s-heading>
            <div className="fb-step-tabs" style={{ marginTop: "0.75rem" }}>
              {steps.map((step) => (
                <button
                  key={step}
                  type="button"
                  className={`fb-step-tab ${activeStep === step ? "active" : ""}`}
                  onClick={() => setActiveStep(step)}
                >
                  Step {step}
                </button>
              ))}
              <button type="button" className="fb-step-tab" onClick={addStep}>
                + Add step
              </button>
            </div>

            <s-text>Add field to step {activeStep}</s-text>
            <div className="fb-palette">
              {FIELD_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  className="fb-palette-btn"
                  onClick={() => addField(type)}
                >
                  <strong>{FIELD_TYPE_META[type].label}</strong>
                  <br />
                  <span>{FIELD_TYPE_META[type].description}</span>
                </button>
              ))}
            </div>

            {stepFields.map((field) => (
              <div
                key={field.index}
                className={`fb-field-card ${selectedIndex === field.index ? "selected" : ""}`}
                onClick={() => setSelectedIndex(field.index)}
              >
                <label className="fb-label">Label</label>
                <input
                  className="fb-input"
                  value={field.label}
                  onChange={(e) => {
                    const next = [...fields];
                    next[field.index] = { ...field, label: e.target.value };
                    setFields(next);
                  }}
                />
                <label className="fb-label" style={{ marginTop: "0.5rem" }}>
                  Type
                </label>
                <select
                  className="fb-select"
                  value={field.field_type}
                  onChange={(e) => {
                    const next = [...fields];
                    next[field.index] = {
                      ...field,
                      field_type: e.target.value as FieldType,
                    };
                    setFields(next);
                  }}
                >
                  {FIELD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {FIELD_TYPE_META[t].label}
                    </option>
                  ))}
                </select>
                {(field.field_type === "dropdown" || field.field_type === "radio") && (
                  <>
                    <label className="fb-label" style={{ marginTop: "0.5rem" }}>
                      Options (comma-separated)
                    </label>
                    <input
                      className="fb-input"
                      value={field.options}
                      onChange={(e) => {
                        const next = [...fields];
                        next[field.index] = { ...field, options: e.target.value };
                        setFields(next);
                      }}
                    />
                  </>
                )}
                {field.field_type === "file_upload" && (
                  <>
                    <label className="fb-label" style={{ marginTop: "0.5rem" }}>
                      Max file size (MB)
                    </label>
                    <input
                      type="number"
                      className="fb-input"
                      min={1}
                      max={20}
                      value={field.max_file_size_mb}
                      onChange={(e) => {
                        const next = [...fields];
                        next[field.index] = {
                          ...field,
                          max_file_size_mb: Number(e.target.value) || 10,
                        };
                        setFields(next);
                      }}
                    />
                    <label className="fb-label" style={{ marginTop: "0.5rem" }}>
                      Allowed types (comma-separated MIME or ext)
                    </label>
                    <input
                      className="fb-input"
                      value={field.allowed_file_types}
                      onChange={(e) => {
                        const next = [...fields];
                        next[field.index] = {
                          ...field,
                          allowed_file_types: e.target.value,
                        };
                        setFields(next);
                      }}
                    />
                  </>
                )}
                <label className="fb-label" style={{ marginTop: "0.5rem" }}>
                  Show only when
                </label>
                <select
                  className="fb-select"
                  value={field.conditional_field_index ?? ""}
                  onChange={(e) => {
                    const next = [...fields];
                    next[field.index] = {
                      ...field,
                      conditional_field_index:
                        e.target.value === "" ? null : Number(e.target.value),
                    };
                    setFields(next);
                  }}
                >
                  <option value="">Always visible</option>
                  {fields
                    .map((f, i) => ({ ...f, i }))
                    .filter((f) => f.i < field.index)
                    .map((f) => (
                      <option key={f.i} value={f.i}>
                        {f.label} (step {f.step_number})
                      </option>
                    ))}
                </select>
                {field.conditional_field_index != null && (
                  <>
                    <label className="fb-label" style={{ marginTop: "0.5rem" }}>
                      Equals value
                    </label>
                    <input
                      className="fb-input"
                      value={field.conditional_equals}
                      onChange={(e) => {
                        const next = [...fields];
                        next[field.index] = {
                          ...field,
                          conditional_equals: e.target.value,
                        };
                        setFields(next);
                      }}
                      placeholder="e.g. Yes or Option A"
                    />
                  </>
                )}
                <label style={{ display: "block", marginTop: "0.5rem" }}>
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(e) => {
                      const next = [...fields];
                      next[field.index] = { ...field, required: e.target.checked };
                      setFields(next);
                    }}
                  />{" "}
                  Required
                </label>
                <div className="fb-field-actions">
                  <s-button variant="tertiary" onClick={() => moveField(field.index, -1)}>
                    Move up
                  </s-button>
                  <s-button variant="tertiary" onClick={() => moveField(field.index, 1)}>
                    Move down
                  </s-button>
                  <s-button
                    variant="tertiary"
                    onClick={() => setFields(fields.filter((_, i) => i !== field.index))}
                  >
                    Delete
                  </s-button>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: "1rem" }}>
            <s-stack direction="inline" gap="base">
              <s-button onClick={() => submit("save")} {...(isBusy ? { loading: true } : {})}>
                Save draft
              </s-button>
            </s-stack>
          </div>
        </div>

        <div className="fb-preview-sticky">
          <div className="fb-panel">
            <s-heading>Live preview</s-heading>
            <div style={{ marginTop: "0.75rem" }}>
              <FormPreview
                name={name}
                buttonText={buttonText}
                primaryColor={primaryColor}
                fields={fields}
                activeStep={activeStep}
                whatsappEnabled={whatsappEnabled}
                whatsappButtonText={whatsappButtonText}
                language={language}
                buttonSize={buttonSize}
                buttonShape={buttonShape}
                buttonCustomHeight={buttonCustomHeight}
                buttonCustomFontSize={buttonCustomFontSize}
                buttonCustomPaddingX={buttonCustomPaddingX}
              />
            </div>
          </div>
        </div>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
