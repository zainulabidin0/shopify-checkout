-- CreateTable
CREATE TABLE "form_analytics_events" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "form_config_id" UUID NOT NULL,
    "session_id" TEXT NOT NULL,
    "step_number" INTEGER NOT NULL,
    "event_type" TEXT NOT NULL,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "form_analytics_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "form_analytics_events_shop_id_form_config_id_idx" ON "form_analytics_events"("shop_id", "form_config_id");

-- CreateIndex
CREATE INDEX "form_analytics_events_form_config_id_step_number_idx" ON "form_analytics_events"("form_config_id", "step_number");

-- AddForeignKey
ALTER TABLE "form_analytics_events" ADD CONSTRAINT "form_analytics_events_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_analytics_events" ADD CONSTRAINT "form_analytics_events_form_config_id_fkey" FOREIGN KEY ("form_config_id") REFERENCES "form_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
