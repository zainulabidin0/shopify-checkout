import type { FormField } from "@prisma/client";
import type { StorefrontSubmitBody, ThemeJson } from "../types/form";

const DRAFT_ORDER_CREATE = `#graphql
  mutation draftOrderCreate($input: DraftOrderInput!) {
    draftOrderCreate(input: $input) {
      draftOrder {
        id
        invoiceUrl
      }
      userErrors {
        field
        message
      }
    }
  }
`;

const DRAFT_ORDER_COMPLETE = `#graphql
  mutation draftOrderComplete($id: ID!, $paymentPending: Boolean) {
    draftOrderComplete(id: $id, paymentPending: $paymentPending) {
      draftOrder {
        id
        order {
          id
          name
          statusPageUrl
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

type AdminGraphql = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

export type { AdminGraphql };

export type PlaceOrderResult = {
  draftOrderId: string;
  mode: "checkout" | "direct_order";
  invoiceUrl?: string;
  orderId?: string;
  orderName?: string;
  orderStatusUrl?: string;
};

function valueByType(
  fields: FormField[],
  responses: StorefrontSubmitBody["responses"],
  fieldType: string,
) {
  const field = fields.find((f) => f.fieldType === fieldType);
  if (!field) return "";
  return (
    responses.find((r) => r.form_field_id === field.id)?.value.trim() ?? ""
  );
}

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstName: "Customer", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function buildShippingAddress(
  fields: FormField[],
  responses: StorefrontSubmitBody["responses"],
) {
  const email = valueByType(fields, responses, "email");
  const phone = valueByType(fields, responses, "phone");
  const fullName = valueByType(fields, responses, "full_name");
  const address1 = valueByType(fields, responses, "address");
  const city = valueByType(fields, responses, "city");
  const zip = valueByType(fields, responses, "postal_code");
  const countryCode = (
    valueByType(fields, responses, "country") || "PK"
  ).toUpperCase();
  const { firstName, lastName } = splitName(fullName || "Customer");

  if (!address1 || !city) return null;

  return {
    firstName,
    lastName,
    address1,
    city,
    zip: zip || undefined,
    countryCode,
    phone: phone || undefined,
  };
}

export async function createDraftOrderFromSubmission(
  admin: AdminGraphql,
  body: StorefrontSubmitBody,
  fields: FormField[],
  customOrderId: string,
  theme?: ThemeJson | null,
): Promise<PlaceOrderResult> {
  const mode =
    theme?.completionMode === "direct_order" ? "direct_order" : "checkout";

  const labelById = new Map(fields.map((f) => [f.id, f.label]));
  const customAttributes = [
    { key: "_ccf_internal_id", value: customOrderId },
    ...body.responses.map((r) => ({
      key: labelById.get(r.form_field_id) ?? r.form_field_id,
      value: r.value,
    })),
  ];

  const email = valueByType(fields, body.responses, "email");
  const phone = valueByType(fields, body.responses, "phone");
  const shippingAddress = buildShippingAddress(fields, body.responses);

  const input: Record<string, unknown> = {
    lineItems: body.cart.map((item) => ({
      variantId: item.variant_id,
      quantity: item.quantity,
    })),
    customAttributes,
    note: "Order placed via Custom Checkout Form",
  };

  if (email) input.email = email;
  if (phone) input.phone = phone;
  if (shippingAddress) {
    input.shippingAddress = shippingAddress;
    input.billingAddress = shippingAddress;
  }

  if (mode === "direct_order" && !shippingAddress) {
    throw new Error(
      "Direct order requires Full name, Address, and City fields on the form.",
    );
  }

  const response = await admin.graphql(DRAFT_ORDER_CREATE, {
    variables: { input },
  });

  const json = await response.json();
  const result = json.data?.draftOrderCreate;

  if (result?.userErrors?.length) {
    throw new Error(
      result.userErrors.map((e: { message: string }) => e.message).join("; "),
    );
  }

  const draftOrder = result?.draftOrder;
  if (!draftOrder?.id) {
    throw new Error("Draft order creation failed.");
  }

  if (mode === "checkout") {
    if (!draftOrder.invoiceUrl) {
      throw new Error("Checkout URL was not returned.");
    }
    return {
      draftOrderId: draftOrder.id as string,
      mode: "checkout",
      invoiceUrl: draftOrder.invoiceUrl as string,
    };
  }

  const completeRes = await admin.graphql(DRAFT_ORDER_COMPLETE, {
    variables: {
      id: draftOrder.id,
      paymentPending: true,
    },
  });
  const completeJson = await completeRes.json();
  const complete = completeJson.data?.draftOrderComplete;

  if (complete?.userErrors?.length) {
    throw new Error(
      complete.userErrors.map((e: { message: string }) => e.message).join("; "),
    );
  }

  const order = complete?.draftOrder?.order;
  if (!order?.id) {
    throw new Error("Order could not be completed from the form.");
  }

  return {
    draftOrderId: draftOrder.id as string,
    mode: "direct_order",
    orderId: order.id as string,
    orderName: order.name as string,
    orderStatusUrl: (order.statusPageUrl as string) || undefined,
  };
}
