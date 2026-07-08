-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "scope" TEXT,
    "expires" TIMESTAMP(3),
    "accessToken" TEXT NOT NULL,
    "userId" BIGINT,
    "firstName" TEXT,
    "lastName" TEXT,
    "email" TEXT,
    "accountOwner" BOOLEAN NOT NULL DEFAULT false,
    "locale" TEXT,
    "collaborator" BOOLEAN DEFAULT false,
    "emailVerified" BOOLEAN DEFAULT false,
    "refreshToken" TEXT,
    "refreshTokenExpires" TIMESTAMP(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shops" (
    "id" UUID NOT NULL,
    "shopify_domain" TEXT NOT NULL,
    "access_token" TEXT,
    "scope" TEXT,
    "plan" TEXT,
    "installed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uninstalled_at" TIMESTAMPTZ(6),

    CONSTRAINT "shops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_configs" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "scope" JSONB NOT NULL,
    "theme_json" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "form_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_fields" (
    "id" UUID NOT NULL,
    "form_config_id" UUID NOT NULL,
    "field_type" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "options_json" JSONB,
    "validation_rules" JSONB NOT NULL,
    "conditional_logic" JSONB,
    "step_number" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "form_fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_orders" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "form_config_id" UUID NOT NULL,
    "shopify_draft_order_id" TEXT NOT NULL,
    "shopify_order_id" TEXT,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "custom_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_responses" (
    "id" UUID NOT NULL,
    "custom_order_id" UUID NOT NULL,
    "form_field_id" UUID NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "form_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_snapshots" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "product_id" TEXT NOT NULL,
    "variant_id" TEXT NOT NULL,
    "location_id" TEXT NOT NULL,
    "available" INTEGER NOT NULL,
    "on_hand" INTEGER NOT NULL,
    "committed" INTEGER NOT NULL,
    "incoming" INTEGER NOT NULL,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_records" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "order_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "variant_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "revenue" DECIMAL(12,2) NOT NULL,
    "location_id" TEXT,
    "channel" TEXT NOT NULL,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_logs" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "resource_type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error_message" TEXT,
    "synced_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shops_shopify_domain_key" ON "shops"("shopify_domain");

-- CreateIndex
CREATE INDEX "form_configs_shop_id_idx" ON "form_configs"("shop_id");

-- CreateIndex
CREATE INDEX "form_fields_form_config_id_idx" ON "form_fields"("form_config_id");

-- CreateIndex
CREATE INDEX "custom_orders_shop_id_idx" ON "custom_orders"("shop_id");

-- CreateIndex
CREATE INDEX "custom_orders_form_config_id_idx" ON "custom_orders"("form_config_id");

-- CreateIndex
CREATE INDEX "custom_orders_shop_id_shopify_draft_order_id_idx" ON "custom_orders"("shop_id", "shopify_draft_order_id");

-- CreateIndex
CREATE INDEX "custom_orders_shop_id_shopify_order_id_idx" ON "custom_orders"("shop_id", "shopify_order_id");

-- CreateIndex
CREATE INDEX "form_responses_custom_order_id_idx" ON "form_responses"("custom_order_id");

-- CreateIndex
CREATE INDEX "form_responses_form_field_id_idx" ON "form_responses"("form_field_id");

-- CreateIndex
CREATE INDEX "inventory_snapshots_shop_id_idx" ON "inventory_snapshots"("shop_id");

-- CreateIndex
CREATE INDEX "inventory_snapshots_recorded_at_idx" ON "inventory_snapshots"("recorded_at");

-- CreateIndex
CREATE INDEX "inventory_snapshots_shop_id_variant_id_location_id_recorded_idx" ON "inventory_snapshots"("shop_id", "variant_id", "location_id", "recorded_at");

-- CreateIndex
CREATE INDEX "sales_records_shop_id_idx" ON "sales_records"("shop_id");

-- CreateIndex
CREATE INDEX "sales_records_shop_id_recorded_at_idx" ON "sales_records"("shop_id", "recorded_at");

-- CreateIndex
CREATE INDEX "sales_records_shop_id_product_id_recorded_at_idx" ON "sales_records"("shop_id", "product_id", "recorded_at");

-- CreateIndex
CREATE INDEX "sync_logs_shop_id_idx" ON "sync_logs"("shop_id");

-- AddForeignKey
ALTER TABLE "form_configs" ADD CONSTRAINT "form_configs_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_fields" ADD CONSTRAINT "form_fields_form_config_id_fkey" FOREIGN KEY ("form_config_id") REFERENCES "form_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_orders" ADD CONSTRAINT "custom_orders_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_orders" ADD CONSTRAINT "custom_orders_form_config_id_fkey" FOREIGN KEY ("form_config_id") REFERENCES "form_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_responses" ADD CONSTRAINT "form_responses_custom_order_id_fkey" FOREIGN KEY ("custom_order_id") REFERENCES "custom_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_responses" ADD CONSTRAINT "form_responses_form_field_id_fkey" FOREIGN KEY ("form_field_id") REFERENCES "form_fields"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_snapshots" ADD CONSTRAINT "inventory_snapshots_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_records" ADD CONSTRAINT "sales_records_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_logs" ADD CONSTRAINT "sync_logs_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
