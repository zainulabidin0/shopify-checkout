export const FIELD_TYPES = [
  "email",
  "phone",
  "full_name",
  "address",
  "city",
  "postal_code",
  "country",
  "short_text",
  "long_text",
  "dropdown",
  "radio",
  "checkbox",
  "file_upload",
  "date",
  "quantity",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_META: Record<
  FieldType,
  { label: string; description: string }
> = {
  email: { label: "Email", description: "Customer email address" },
  phone: { label: "Phone", description: "Phone / WhatsApp number" },
  full_name: { label: "Full name", description: "Customer name for delivery" },
  address: { label: "Address", description: "Street address" },
  city: { label: "City", description: "City / town" },
  postal_code: { label: "Postal code", description: "ZIP / postal code" },
  country: { label: "Country", description: "Country / region code" },
  short_text: { label: "Short text", description: "Single-line input" },
  long_text: { label: "Long text", description: "Multi-line textarea" },
  dropdown: { label: "Dropdown", description: "Select one option" },
  radio: { label: "Choice pills", description: "Tap to select one option" },
  checkbox: { label: "Checkbox", description: "Yes / no toggle" },
  file_upload: { label: "File upload", description: "Image or document" },
  date: { label: "Date", description: "Date picker" },
  quantity: { label: "Quantity", description: "Number stepper" },
};

export type ValidationRules = {
  required?: boolean;
  min_length?: number;
  max_length?: number;
  regex?: string;
  max_file_size_mb?: number;
  allowed_file_types?: string[];
};

export type ConditionalLogic = {
  show_if_field_id: string;
  equals: string;
};

export type FormScope =
  | { type: "store_wide" }
  | { type: "collection"; ids: string[] }
  | { type: "product"; ids: string[] };

export type CompletionMode = "checkout" | "direct_order";
export type ThemeLanguage = "en" | "ur";
export type ThemeButtonSize = "sm" | "md" | "lg" | "custom";
export type ThemeButtonShape = "square" | "rounded" | "pill";

export type ThemeJson = {
  primaryColor?: string;
  buttonText?: string;
  buyNowText?: string;
  fontFamily?: string;
  /** checkout = Shopify invoice URL; direct_order = place pending/COD order immediately */
  completionMode?: CompletionMode;
  language?: ThemeLanguage;
  buttonSize?: ThemeButtonSize;
  buttonShape?: ThemeButtonShape;
  buttonCustomHeight?: number;
  buttonCustomFontSize?: number;
  buttonCustomPaddingX?: number;
  whatsappEnabled?: boolean;
  whatsappNumber?: string;
  whatsappButtonText?: string;
  whatsappMessage?: string;
};

export type StorefrontSubmitBody = {
  shop: string;
  form_config_id: string;
  cart: Array<{ variant_id: string; quantity: number }>;
  responses: Array<{ form_field_id: string; value: string }>;
  website?: string; // honeypot
};

export type FieldValidationError = {
  form_field_id: string;
  message: string;
};

export type FormAnalyticsEventType = "step_view" | "submit_start" | "submit_complete";
