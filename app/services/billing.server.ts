import type { authenticate } from "../shopify.server";
import {
  FREE_TIER_LIMITS,
  isBillingTestMode,
  PRO_PLAN,
  PRO_PLAN_PRICE,
} from "../config/billing";

type AdminBilling = Awaited<
  ReturnType<typeof authenticate.admin>
>["billing"];

export async function getBillingStatus(billing: AdminBilling) {
  const result = await billing.check({ plans: [PRO_PLAN], isTest: isBillingTestMode() });

  const subscription = result.appSubscriptions[0];
  const onTrial =
    Boolean(subscription?.trialDays) && (subscription?.trialDays ?? 0) > 0;

  return {
    plan: result.hasActivePayment ? ("pro" as const) : ("free" as const),
    has_active_payment: result.hasActivePayment,
    on_trial: onTrial,
    trial_days_remaining: subscription?.trialDays ?? 0,
    subscription_id: subscription?.id ?? null,
    subscription_name: subscription?.name ?? null,
    limits: FREE_TIER_LIMITS,
    pro_price: PRO_PLAN_PRICE,
    is_test_mode: isBillingTestMode(),
  };
}

export function canCreateForm(formCount: number, hasPro: boolean) {
  if (hasPro) return { allowed: true as const };
  if (formCount >= FREE_TIER_LIMITS.maxForms) {
    return {
      allowed: false as const,
      reason: `Free plan allows ${FREE_TIER_LIMITS.maxForms} form. Upgrade to Pro for unlimited forms.`,
    };
  }
  return { allowed: true as const };
}
