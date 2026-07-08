export const PRO_PLAN = "Pro subscription" as const;

export const FREE_TIER_LIMITS = {
  maxForms: 1,
} as const;

export const PRO_PLAN_PRICE = {
  amount: 29,
  currencyCode: "USD",
  trialDays: 14,
} as const;

export function isBillingTestMode() {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.BILLING_TEST_MODE === "true"
  );
}
