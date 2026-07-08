import prisma from "../db.server";
import type { FormAnalyticsEventType } from "../types/form";

export async function recordFormAnalyticsEvent(input: {
  shopId: string;
  formConfigId: string;
  sessionId: string;
  stepNumber: number;
  eventType: FormAnalyticsEventType;
}) {
  await prisma.formAnalyticsEvent.create({
    data: {
      shopId: input.shopId,
      formConfigId: input.formConfigId,
      sessionId: input.sessionId.slice(0, 128),
      stepNumber: input.stepNumber,
      eventType: input.eventType,
    },
  });
}

export async function getFormAnalytics(shopId: string, formConfigId: string) {
  const [fields, responses, orders, events] = await Promise.all([
    prisma.formField.findMany({
      where: { formConfigId },
      orderBy: [{ stepNumber: "asc" }, { sortOrder: "asc" }],
    }),
    prisma.formResponse.findMany({
      where: { formField: { formConfigId } },
      include: { formField: true },
    }),
    prisma.customOrder.findMany({
      where: { shopId, formConfigId },
      select: { id: true, status: true },
    }),
    prisma.formAnalyticsEvent.findMany({
      where: { shopId, formConfigId },
      select: { sessionId: true, stepNumber: true, eventType: true },
    }),
  ]);

  const totalSubmissions = orders.length;
  const checkoutStarted = orders.filter(
    (o) => o.status !== "draft_created",
  ).length;
  const paidOrders = orders.filter((o) => o.status === "paid").length;

  const stepViews = new Map<number, Set<string>>();
  for (const event of events) {
    if (event.eventType !== "step_view") continue;
    if (!stepViews.has(event.stepNumber)) {
      stepViews.set(event.stepNumber, new Set());
    }
    stepViews.get(event.stepNumber)!.add(event.sessionId);
  }

  const steps = [...new Set(fields.map((f) => f.stepNumber))].sort(
    (a, b) => a - b,
  );

  const stepStats = steps.map((stepNumber, index) => {
    const viewers = stepViews.get(stepNumber)?.size ?? 0;
    const nextViewers = stepViews.get(steps[index + 1])?.size ?? paidOrders;
    const dropOff =
      viewers > 0 && index < steps.length - 1
        ? Math.round(((viewers - nextViewers) / viewers) * 100)
        : 0;

    return {
      step_number: stepNumber,
      viewers,
      drop_off_percent: Math.max(0, dropOff),
      completion_rate_percent:
        viewers > 0 ? Math.round((nextViewers / viewers) * 100) : 0,
    };
  });

  const fieldStats = fields.map((field) => {
    const fieldResponses = responses.filter((r) => r.formFieldId === field.id);
    const valueCounts = new Map<string, number>();

    for (const r of fieldResponses) {
      const key = r.value.trim() || "(empty)";
      valueCounts.set(key, (valueCounts.get(key) ?? 0) + 1);
    }

    const topAnswers = [...valueCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([value, count]) => ({
        value,
        count,
        percent:
          fieldResponses.length > 0
            ? Math.round((count / fieldResponses.length) * 100)
            : 0,
      }));

    return {
      field_id: field.id,
      label: field.label,
      field_type: field.fieldType,
      response_count: fieldResponses.length,
      top_answers: topAnswers,
    };
  });

  return {
    summary: {
      total_submissions: totalSubmissions,
      checkout_started: checkoutStarted,
      paid_orders: paidOrders,
      completion_rate_percent:
        checkoutStarted > 0
          ? Math.round((paidOrders / checkoutStarted) * 100)
          : 0,
    },
    step_stats: stepStats,
    field_stats: fieldStats,
  };
}
