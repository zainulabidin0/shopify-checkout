import { data, type LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { getBillingStatus } from "../services/billing.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { billing } = await authenticate.admin(request);
  const status = await getBillingStatus(billing);
  return data({ billing: status });
};
