import d from"node:crypto";import{getDbPool as N,resetDbSessionCache as L}from"./client.js";import{runAsSystem as A}from"./tenancy.js";const I=748201935,n="40P01",_=4;let T=null;async function s(){if(!T){const e=d.createHash("sha256");await r({async query(E){e.update(E.replace(/\s+/g," ").trim()).update(`
`)}}),T=e.digest("hex")}return T}async function i(e){return(await e.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS present")).rows[0]?.present?(await e.query("SELECT fingerprint FROM schema_migrations WHERE id = 1")).rows[0]?.fingerprint===await s():!1}async function l(e={}){try{await A(()=>O(e))}finally{L()}}async function O(e){const E=N();if(!(!e.force&&await i(E)))for(let t=1;;t++)try{await u(!!e.force);return}catch(a){if(a?.code!==n||t>_)throw a;console.warn(`\u26A0\uFE0F Migraciones interrumpidas por un bloqueo cruzado; reintento ${t} de ${_}...`),await new Promise(o=>setTimeout(o,200*t+Math.floor(Math.random()*200)))}}async function u(e){const t=await N().connect();try{if(await t.query("BEGIN"),await t.query("SELECT pg_advisory_xact_lock($1)",[I]),!e&&await i(t)){await t.query("COMMIT");return}console.log("\u{1F504} Ejecutando migraciones DDL en PostgreSQL..."),await r(t),await t.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT PRIMARY KEY CHECK (id = 1),
        fingerprint VARCHAR(64) NOT NULL,
        applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
      );
    `),await t.query(`INSERT INTO schema_migrations (id, fingerprint, applied_at) VALUES (1, $1, NOW())
       ON CONFLICT (id) DO UPDATE SET fingerprint = EXCLUDED.fingerprint, applied_at = NOW()`,[await s()]),await t.query("COMMIT"),console.log("\u2705 Migraciones aplicadas con \xE9xito.")}catch(a){throw await t.query("ROLLBACK").catch(()=>{}),a?.code!==n&&console.error("\u274C Error ejecutando migraciones:",a),a}finally{t.release()}}async function r(e){await e.query(`
    DO $$ BEGIN
      CREATE TYPE user_role AS ENUM ('BUSINESS_ADMIN', 'WAREHOUSE_OPERATOR', 'SALES_AGENT', 'TECHNICAL_SUPPORT');
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      CREATE TYPE order_status AS ENUM ('DRAFT', 'PENDING_PAYMENT', 'PAYMENT_REVIEW', 'PAID', 'IN_PREPARATION', 'READY_FOR_PICKUP', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'EXPIRED');
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      CREATE TYPE payment_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'IN_PROCESS', 'REFUNDED', 'PARTIALLY_REFUNDED', 'CHARGED_BACK');
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      CREATE TYPE inventory_movement_type AS ENUM ('IN_PURCHASE', 'SALE_DELIVERY', 'RESERVATION_HOLD', 'RESERVATION_RELEASE', 'CUSTOMER_RETURN', 'MANUAL_ADJUSTMENT', 'DAMAGED_LOSS', 'ORDER_CANCELLED');
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
  `),await e.query(`
    CREATE SEQUENCE IF NOT EXISTS order_code_seq START WITH 1001 INCREMENT BY 1;
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      business_name VARCHAR(150) NOT NULL,
      legal_tax_id VARCHAR(50),
      contact_phone VARCHAR(50),
      contact_email VARCHAR(100),
      currency VARCHAR(3) DEFAULT 'ARS' NOT NULL,
      branding JSONB DEFAULT '{"primaryColor": "#2563EB", "logoUrl": null, "faviconUrl": null}'::jsonb NOT NULL,
      ai_settings JSONB DEFAULT '{"assistantName": "Asistente Virtual", "provider": "openai", "model": "gpt-4o-mini", "tone": "comercial_cordial"}'::jsonb NOT NULL,
      is_onboarding_completed BOOLEAN DEFAULT false NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(150) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      role user_role DEFAULT 'SALES_AGENT' NOT NULL,
      is_active BOOLEAN DEFAULT true NOT NULL,
      temporary_access_expires_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS encrypted_secrets (
      key_name VARCHAR(50) PRIMARY KEY,
      encrypted_payload TEXT NOT NULL,
      iv VARCHAR(64) NOT NULL,
      tag VARCHAR(64) NOT NULL,
      masked_value VARCHAR(50) NOT NULL,
      status VARCHAR(20) DEFAULT 'ACTIVE' NOT NULL,
      last_validated_at TIMESTAMP WITH TIME ZONE,
      updated_by_user_id UUID REFERENCES users(id),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(255) NOT NULL,
      sku_base VARCHAR(100) UNIQUE NOT NULL,
      description TEXT,
      category VARCHAR(100) NOT NULL,
      images JSONB DEFAULT '[]'::jsonb NOT NULL,
      base_price NUMERIC(12, 2) NOT NULL,
      wholesale_price NUMERIC(12, 2) NOT NULL,
      cost_price NUMERIC(12, 2),
      min_wholesale_units INT DEFAULT 1 NOT NULL,
      is_active BOOLEAN DEFAULT true NOT NULL,
      archived_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      product_id UUID REFERENCES products(id) ON DELETE RESTRICT NOT NULL,
      sku VARCHAR(100) UNIQUE NOT NULL,
      size VARCHAR(20) NOT NULL,
      color_name VARCHAR(50) NOT NULL,
      color_hex VARCHAR(7) NOT NULL,
      physical_stock INT DEFAULT 0 NOT NULL,
      reserved_stock INT DEFAULT 0 NOT NULL,
      is_active BOOLEAN DEFAULT true NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      CONSTRAINT chk_positive_physical CHECK (physical_stock >= 0),
      CONSTRAINT chk_positive_reserved CHECK (reserved_stock >= 0),
      CONSTRAINT chk_stock_coherence CHECK (physical_stock >= reserved_stock)
    );

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      variant_id UUID REFERENCES product_variants(id) NOT NULL,
      movement_type inventory_movement_type NOT NULL,
      quantity INT NOT NULL,
      physical_before INT NOT NULL,
      physical_after INT NOT NULL,
      reserved_before INT NOT NULL,
      reserved_after INT NOT NULL,
      reference_order_id UUID,
      reason TEXT NOT NULL,
      created_by_user_id UUID REFERENCES users(id),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      phone_number VARCHAR(30) UNIQUE NOT NULL,
      full_name VARCHAR(150),
      business_name VARCHAR(150),
      tax_id VARCHAR(50),
      notes TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      order_code VARCHAR(20) UNIQUE NOT NULL,
      customer_id UUID REFERENCES customers(id) NOT NULL,
      status order_status DEFAULT 'PENDING_PAYMENT' NOT NULL,
      payment_status payment_status DEFAULT 'PENDING' NOT NULL,
      total_amount NUMERIC(12, 2) NOT NULL,
      currency VARCHAR(3) DEFAULT 'ARS' NOT NULL,
      shipping_type VARCHAR(50) DEFAULT 'PICKUP' NOT NULL,
      shipping_address JSONB,
      reservation_expires_at TIMESTAMP WITH TIME ZONE,
      notes TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id UUID REFERENCES orders(id) ON DELETE CASCADE NOT NULL,
      variant_id UUID REFERENCES product_variants(id) NOT NULL,
      product_name_snapshot VARCHAR(255) NOT NULL,
      sku_snapshot VARCHAR(100) NOT NULL,
      size_snapshot VARCHAR(20) NOT NULL,
      color_name_snapshot VARCHAR(50) NOT NULL,
      quantity INT NOT NULL,
      unit_price NUMERIC(12, 2) NOT NULL,
      subtotal NUMERIC(12, 2) NOT NULL,
      is_picked BOOLEAN DEFAULT false NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id UUID REFERENCES orders(id) NOT NULL,
      provider VARCHAR(50) DEFAULT 'MERCADOPAGO' NOT NULL,
      external_payment_id VARCHAR(100),
      idempotency_key VARCHAR(100) UNIQUE NOT NULL,
      status payment_status NOT NULL,
      transaction_amount NUMERIC(12, 2) NOT NULL,
      currency VARCHAR(3) DEFAULT 'ARS' NOT NULL,
      raw_payload JSONB,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      provider VARCHAR(50) NOT NULL,
      external_event_id VARCHAR(150),
      event_type VARCHAR(100) NOT NULL,
      payload JSONB NOT NULL,
      signature_valid BOOLEAN NOT NULL,
      processing_status VARCHAR(30) DEFAULT 'PENDING' NOT NULL,
      retry_count INT DEFAULT 0 NOT NULL,
      last_error TEXT,
      received_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      processed_at TIMESTAMP WITH TIME ZONE,
      CONSTRAINT uq_provider_event UNIQUE (provider, external_event_id)
    );

    CREATE TABLE IF NOT EXISTS outbox_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      aggregate_type VARCHAR(50) NOT NULL,
      aggregate_id VARCHAR(100) NOT NULL,
      event_type VARCHAR(100) NOT NULL,
      payload JSONB NOT NULL,
      processed BOOLEAN DEFAULT false NOT NULL,
      retry_count INT DEFAULT 0 NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      processed_at TIMESTAMP WITH TIME ZONE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      action VARCHAR(100) NOT NULL,
      actor_id UUID REFERENCES users(id),
      actor_email VARCHAR(100),
      ip_address VARCHAR(45),
      details JSONB,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id VARCHAR(100) PRIMARY KEY,
      user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
      expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      customer_id UUID REFERENCES customers(id),
      channel VARCHAR(30) DEFAULT 'WHATSAPP' NOT NULL,
      external_chat_id VARCHAR(100) NOT NULL UNIQUE,
      status VARCHAR(30) DEFAULT 'AI_ACTIVE' NOT NULL,
      cart_metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
      last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversation_messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE NOT NULL,
      sender VARCHAR(20) NOT NULL,
      external_message_id VARCHAR(150) UNIQUE,
      text TEXT NOT NULL,
      tool_calls JSONB,
      tokens_input INT DEFAULT 0 NOT NULL,
      tokens_output INT DEFAULT 0 NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
  `),await e.query(`
    CREATE INDEX IF NOT EXISTS idx_product_variants_sku ON product_variants(sku);
    CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON product_variants(product_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_order_code ON orders(order_code);
    CREATE INDEX IF NOT EXISTS idx_inventory_movements_variant ON inventory_movements(variant_id);
    CREATE INDEX IF NOT EXISTS idx_webhook_events_status ON webhook_events(processing_status);
    CREATE INDEX IF NOT EXISTS idx_outbox_events_processed ON outbox_events(processed);
    CREATE INDEX IF NOT EXISTS idx_conversations_chat ON conversations(external_chat_id);
    CREATE INDEX IF NOT EXISTS idx_conv_messages_conv ON conversation_messages(conversation_id);
  `),await e.query(`
    ALTER TABLE app_settings 
      ADD COLUMN IF NOT EXISTS business_timezone VARCHAR(50) DEFAULT 'America/Argentina/Buenos_Aires' NOT NULL,
      ADD COLUMN IF NOT EXISTS business_segments JSONB DEFAULT '["Mujer", "Hombre"]'::jsonb NOT NULL,
      ADD COLUMN IF NOT EXISTS minimum_order_amount NUMERIC(12, 2) DEFAULT 0 NOT NULL;

    ALTER TABLE products 
      ADD COLUMN IF NOT EXISTS product_type_id UUID,
      ADD COLUMN IF NOT EXISTS sale_modes JSONB DEFAULT '["UNIT"]'::jsonb NOT NULL;

    ALTER TABLE product_variants 
      ADD COLUMN IF NOT EXISTS attribute_values JSONB DEFAULT '{}'::jsonb NOT NULL;

    ALTER TABLE order_items 
      ADD COLUMN IF NOT EXISTS sale_mode_snapshot VARCHAR(30) DEFAULT 'UNIT' NOT NULL,
      ADD COLUMN IF NOT EXISTS applied_unit_price NUMERIC(12, 2),
      ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12, 2) DEFAULT 0 NOT NULL,
      ADD COLUMN IF NOT EXISTS promotion_id_snapshot UUID,
      ADD COLUMN IF NOT EXISTS curve_id_snapshot UUID,
      ADD COLUMN IF NOT EXISTS pack_id_snapshot UUID,
      ADD COLUMN IF NOT EXISTS attribute_values_snapshot JSONB DEFAULT '{}'::jsonb NOT NULL,
      ADD COLUMN IF NOT EXISTS rule_applied_snapshot VARCHAR(150);
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS product_types (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(100) NOT NULL,
      slug VARCHAR(100) UNIQUE NOT NULL,
      business_segment VARCHAR(50) NOT NULL,
      icon VARCHAR(50),
      description TEXT,
      is_active BOOLEAN DEFAULT true NOT NULL,
      sort_order INT DEFAULT 0 NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attribute_definitions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(100) NOT NULL,
      slug VARCHAR(100) UNIQUE NOT NULL,
      attribute_type VARCHAR(30) NOT NULL,
      default_options JSONB DEFAULT '[]'::jsonb NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_type_attributes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      product_type_id UUID REFERENCES product_types(id) ON DELETE CASCADE NOT NULL,
      attribute_definition_id UUID REFERENCES attribute_definitions(id) ON DELETE CASCADE NOT NULL,
      is_required BOOLEAN DEFAULT true NOT NULL,
      sort_order INT DEFAULT 0 NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      CONSTRAINT uq_type_attr UNIQUE(product_type_id, attribute_definition_id)
    );

    CREATE TABLE IF NOT EXISTS product_curves (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
      name VARCHAR(100) NOT NULL,
      total_units INT NOT NULL,
      price NUMERIC(12, 2),
      is_active BOOLEAN DEFAULT true NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_curve_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      curve_id UUID REFERENCES product_curves(id) ON DELETE CASCADE NOT NULL,
      variant_id UUID REFERENCES product_variants(id),
      size VARCHAR(50) NOT NULL,
      color_name VARCHAR(50),
      quantity INT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_packs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
      name VARCHAR(100) NOT NULL,
      pack_type VARCHAR(30) DEFAULT 'FIXED_VARIANTS' NOT NULL,
      total_units INT NOT NULL,
      pack_price NUMERIC(12, 2) NOT NULL,
      is_active BOOLEAN DEFAULT true NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_pack_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      pack_id UUID REFERENCES product_packs(id) ON DELETE CASCADE NOT NULL,
      variant_id UUID REFERENCES product_variants(id),
      quantity INT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS price_tiers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
      min_quantity INT NOT NULL,
      max_quantity INT,
      unit_price NUMERIC(12, 2) NOT NULL,
      discount_percentage NUMERIC(5, 2),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promotions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(150) NOT NULL,
      promotion_type VARCHAR(40) NOT NULL,
      discount_percentage NUMERIC(5, 2),
      fixed_price NUMERIC(12, 2),
      target_type VARCHAR(30) DEFAULT 'PRODUCT' NOT NULL,
      target_product_id UUID REFERENCES products(id) ON DELETE CASCADE,
      target_category VARCHAR(100),
      min_units INT DEFAULT 1 NOT NULL,
      start_at TIMESTAMP WITH TIME ZONE,
      end_at TIMESTAMP WITH TIME ZONE,
      priority INT DEFAULT 10 NOT NULL,
      is_active BOOLEAN DEFAULT true NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS commercial_schedule_rules (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(150) NOT NULL,
      days_of_week JSONB DEFAULT '[]'::jsonb NOT NULL,
      start_time VARCHAR(5),
      end_time VARCHAR(5),
      sale_modes_enabled JSONB DEFAULT '["UNIT"]'::jsonb NOT NULL,
      minimum_units_override INT,
      price_tier_override JSONB,
      is_active BOOLEAN DEFAULT true NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
  `),await e.query(`
    CREATE INDEX IF NOT EXISTS idx_products_type_id ON products(product_type_id);
    CREATE INDEX IF NOT EXISTS idx_price_tiers_product ON price_tiers(product_id);
    CREATE INDEX IF NOT EXISTS idx_product_curves_product ON product_curves(product_id);
    CREATE INDEX IF NOT EXISTS idx_product_packs_product ON product_packs(product_id);
    CREATE INDEX IF NOT EXISTS idx_promotions_active_dates ON promotions(is_active, start_at, end_at);
    CREATE INDEX IF NOT EXISTS idx_schedule_rules_active ON commercial_schedule_rules(is_active);
  `),await e.query(`
    UPDATE product_variants
    SET attribute_values = jsonb_build_object('size', size, 'color', color_name)
    WHERE attribute_values = '{}'::jsonb AND size IS NOT NULL;
  `),await e.query(`
    ALTER TABLE app_settings 
      ADD COLUMN IF NOT EXISTS legal_name VARCHAR(150),
      ADD COLUMN IF NOT EXISTS icon_url TEXT,
      ADD COLUMN IF NOT EXISTS primary_color VARCHAR(20) DEFAULT '#2563eb' NOT NULL,
      ADD COLUMN IF NOT EXISTS secondary_color VARCHAR(20),
      ADD COLUMN IF NOT EXISTS whatsapp_phone VARCHAR(50),
      ADD COLUMN IF NOT EXISTS address TEXT,
      ADD COLUMN IF NOT EXISTS city VARCHAR(100),
      ADD COLUMN IF NOT EXISTS province VARCHAR(100),
      ADD COLUMN IF NOT EXISTS assistant_welcome_message TEXT,
      ADD COLUMN IF NOT EXISTS public_slug VARCHAR(100) DEFAULT 'catalogo-mayorista' NOT NULL,
      ADD COLUMN IF NOT EXISTS public_base_url TEXT;
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS usage_ledger (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      provider VARCHAR(50) NOT NULL,
      operation VARCHAR(100) NOT NULL,
      model VARCHAR(100),
      input_tokens INT DEFAULT 0 NOT NULL,
      output_tokens INT DEFAULT 0 NOT NULL,
      cached_tokens INT DEFAULT 0 NOT NULL,
      total_tokens INT DEFAULT 0 NOT NULL,
      request_count INT DEFAULT 1 NOT NULL,
      calculated_cost NUMERIC(12, 6) DEFAULT 0 NOT NULL,
      currency VARCHAR(3) DEFAULT 'USD' NOT NULL,
      pricing_version VARCHAR(50) NOT NULL,
      pricing_snapshot JSONB NOT NULL,
      metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_usage_ledger_provider ON usage_ledger(provider);
    CREATE INDEX IF NOT EXISTS idx_usage_ledger_created_at ON usage_ledger(created_at);
    CREATE INDEX IF NOT EXISTS idx_usage_ledger_model ON usage_ledger(model);
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS product_images (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
      variant_id UUID REFERENCES product_variants(id) ON DELETE SET NULL,
      storage_key TEXT NOT NULL,
      url TEXT NOT NULL,
      alt_text VARCHAR(255),
      sort_order INT DEFAULT 0 NOT NULL,
      is_primary BOOLEAN DEFAULT false NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images(product_id);
    CREATE INDEX IF NOT EXISTS idx_product_images_variant_id ON product_images(variant_id);
    CREATE INDEX IF NOT EXISTS idx_product_images_storage_key ON product_images(storage_key);
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id VARCHAR(64),
      ADD COLUMN IF NOT EXISTS whatsapp_business_account_id VARCHAR(64);
  `),await e.query(`
    UPDATE app_settings
    SET whatsapp_phone_number_id = legacy.encrypted_payload, updated_at = NOW()
    FROM (
      SELECT encrypted_payload FROM encrypted_secrets
      WHERE key_name = 'META_PHONE_NUMBER_ID' AND encrypted_payload ~ '^[0-9]{5,32}$'
    ) legacy
    WHERE app_settings.whatsapp_phone_number_id IS NULL
      AND app_settings.id = (SELECT id FROM app_settings ORDER BY id ASC LIMIT 1);

    DELETE FROM encrypted_secrets
    WHERE key_name = 'META_PHONE_NUMBER_ID'
      AND EXISTS (SELECT 1 FROM app_settings WHERE whatsapp_phone_number_id IS NOT NULL);
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS instagram_account_id VARCHAR(64),
      ADD COLUMN IF NOT EXISTS instagram_username VARCHAR(100);
  `),await e.query(`
    ALTER TABLE customers
      ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{}'::jsonb NOT NULL;
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS follow_ups (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      kind VARCHAR(40) NOT NULL,
      order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
      conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
      customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
      channel VARCHAR(30),
      status VARCHAR(20) NOT NULL,
      reason VARCHAR(300),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
    -- Un \xFAnico recordatorio de pago por pedido, aunque corran dos procesos a la vez
    CREATE UNIQUE INDEX IF NOT EXISTS uq_follow_ups_kind_order ON follow_ups (kind, order_id) WHERE order_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_follow_ups_conversation ON follow_ups (conversation_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_follow_ups_created ON follow_ups (created_at DESC);
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS facebook_page_id VARCHAR(64),
      ADD COLUMN IF NOT EXISTS facebook_page_name VARCHAR(150);
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS tiktok_app_id VARCHAR(100),
      ADD COLUMN IF NOT EXISTS tiktok_business_id VARCHAR(200),
      ADD COLUMN IF NOT EXISTS tiktok_username VARCHAR(150),
      ADD COLUMN IF NOT EXISTS tiktok_token_expires_at TIMESTAMP WITH TIME ZONE;

    CREATE TABLE IF NOT EXISTS tiktok_conversations (
      contact_key VARCHAR(30) PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      display_name VARCHAR(150),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS retail_sales_enabled BOOLEAN DEFAULT false NOT NULL;

    ALTER TABLE promotions
      ADD COLUMN IF NOT EXISTS label VARCHAR(30) DEFAULT 'OFERTA' NOT NULL;
  `),await e.query(`
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'CHARGED_BACK';

    ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS reconciliation_status VARCHAR(50) DEFAULT 'UNPAID' NOT NULL,
      ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(12, 2) DEFAULT 0 NOT NULL,
      ADD COLUMN IF NOT EXISTS balance_due NUMERIC(12, 2) DEFAULT 0 NOT NULL;

    -- Backfill inicial de reconciliation_status para consistencia hist\xF3rica
    UPDATE orders
    SET reconciliation_status = CASE
      WHEN status = 'PAID' OR payment_status = 'APPROVED' THEN 'PAID'
      WHEN status = 'PAYMENT_REVIEW' THEN 'PAYMENT_REVIEW'
      ELSE 'UNPAID'
    END,
    amount_paid = CASE
      WHEN status = 'PAID' OR payment_status = 'APPROVED' THEN total_amount
      ELSE 0
    END,
    balance_due = CASE
      WHEN status = 'PAID' OR payment_status = 'APPROVED' THEN 0
      ELSE total_amount
    END
    WHERE reconciliation_status = 'UNPAID' AND amount_paid = 0 AND (status = 'PAID' OR payment_status = 'APPROVED');
  `),await e.query(`
    ALTER TABLE conversation_messages
      ADD COLUMN IF NOT EXISTS media_urls JSONB DEFAULT '[]'::jsonb;

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT,
      status VARCHAR(20) DEFAULT 'ACTIVE' NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_push_sub_endpoint ON push_subscriptions(endpoint);
    CREATE INDEX IF NOT EXISTS idx_push_sub_status ON push_subscriptions(status);

    CREATE TABLE IF NOT EXISTS push_notifications_log (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      message_id VARCHAR(255) NOT NULL UNIQUE,
      status VARCHAR(50) DEFAULT 'PROCESSING' NOT NULL,
      sent_count INT DEFAULT 0 NOT NULL,
      attempt_count INT DEFAULT 1 NOT NULL,
      last_error TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );

    ALTER TABLE push_notifications_log
      ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'PROCESSING' NOT NULL,
      ADD COLUMN IF NOT EXISTS attempt_count INT DEFAULT 1 NOT NULL,
      ADD COLUMN IF NOT EXISTS last_error TEXT,
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_push_log_message_id ON push_notifications_log(message_id);
  `),await e.query(`
    -- Importe devuelto de cada cobro: permite calcular el neto real de un reembolso parcial
    ALTER TABLE payments
      ADD COLUMN IF NOT EXISTS refunded_amount NUMERIC(12, 2) DEFAULT 0 NOT NULL;

    -- Archivar saca el pedido de las listas de trabajo. No borra nada: pagos, movimientos y balance quedan intactos
    ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE,
      ADD COLUMN IF NOT EXISTS archived_by_user_id UUID REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS archive_reason TEXT;

    CREATE INDEX IF NOT EXISTS idx_orders_archived_at ON orders(archived_at);
  `),await e.query(`
    -- NULL = instalaci\xF3n anterior a esta funci\xF3n: se comporta como indumentaria (talle y color), igual que siempre
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS business_profile JSONB;

    -- La primera opci\xF3n ya no es solo un talle: puede ser una presentaci\xF3n o un tama\xF1o con m\xE1s letras
    ALTER TABLE product_variants ALTER COLUMN size TYPE VARCHAR(50);
    ALTER TABLE order_items ALTER COLUMN size_snapshot TYPE VARCHAR(50);
  `),await e.query(`
    -- NULL = sin configurar: efectivo en caja para retiros; transferencia desactivada hasta cargar los datos
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS payment_options JSONB;

    -- NULL = pedido anterior a esta funci\xF3n o "a coordinar con el vendedor"
    ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30);
  `),await e.query(`
    ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS ticket_printed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS ticket_print_count INTEGER NOT NULL DEFAULT 0;
  `),await e.query(`
    ALTER TABLE products
      ADD COLUMN IF NOT EXISTS sale_unit_name VARCHAR(30),
      ADD COLUMN IF NOT EXISTS sale_unit_size INTEGER NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS sale_unit_mixable BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS sale_unit_loose BOOLEAN NOT NULL DEFAULT false;
  `),await e.query(`
    ALTER TABLE products
      ADD COLUMN IF NOT EXISTS brand VARCHAR(80),
      ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '[]'::jsonb;
  `),await e.query(`
    ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS payment_notified_at TIMESTAMPTZ;
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS support_link_token TEXT;
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS custom_domain TEXT,
      ADD COLUMN IF NOT EXISTS custom_domain_status VARCHAR(20),
      ADD COLUMN IF NOT EXISTS custom_domain_ref TEXT,
      ADD COLUMN IF NOT EXISTS custom_domain_records JSONB NOT NULL DEFAULT '[]'::jsonb;
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS whatsapp_community_url TEXT;
  `),await e.query(`
    ALTER TABLE products
      ADD COLUMN IF NOT EXISTS collections TEXT[] NOT NULL DEFAULT '{}';
  `),await e.query(`
    ALTER TABLE products
      ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT false;
  `),await e.query(`
    ALTER TABLE products
      ADD COLUMN IF NOT EXISTS video_url TEXT;
  `),await e.query(`
    ALTER TABLE order_items
      ADD COLUMN IF NOT EXISTS sale_unit_name_snapshot VARCHAR(30),
      ADD COLUMN IF NOT EXISTS sale_unit_size_snapshot INTEGER;
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 3;
    ALTER TABLE payments
      ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE;
    ALTER TABLE order_items
      ADD COLUMN IF NOT EXISTS unit_cost_snapshot NUMERIC(12, 2);
  `),await e.query(`
    UPDATE payments
       SET approved_at = COALESCE(
             CASE WHEN raw_payload->>'date_approved' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}'
                  THEN (raw_payload->>'date_approved')::timestamptz END,
             CASE WHEN raw_payload->>'registeredAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}'
                  THEN (raw_payload->>'registeredAt')::timestamptz END,
             created_at)
     WHERE approved_at IS NULL
       AND status IN ('APPROVED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK');
  `),await e.query("CREATE INDEX IF NOT EXISTS idx_payments_approved_at ON payments (approved_at) WHERE approved_at IS NOT NULL;"),await e.query(`
    CREATE TABLE IF NOT EXISTS cash_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      opened_by_user_id UUID REFERENCES users(id),
      opened_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      opening_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (opening_amount >= 0),
      closed_by_user_id UUID REFERENCES users(id),
      closed_at TIMESTAMP WITH TIME ZONE,
      counted_amount NUMERIC(12, 2),
      expected_amount NUMERIC(12, 2),
      difference NUMERIC(12, 2),
      notes TEXT
    );
    ALTER TABLE payments ADD COLUMN IF NOT EXISTS cash_session_id UUID REFERENCES cash_sessions(id);
    CREATE INDEX IF NOT EXISTS idx_payments_cash_session ON payments (cash_session_id) WHERE cash_session_id IS NOT NULL;
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS sale_channel VARCHAR(20);
    CREATE INDEX IF NOT EXISTS idx_orders_sale_channel ON orders (sale_channel) WHERE sale_channel IS NOT NULL;
    ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS barcode VARCHAR(64);
  `),await e.query(`
    ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS pack_barcode VARCHAR(64);
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS returned_amount NUMERIC(12, 2) NOT NULL DEFAULT 0;
    CREATE TABLE IF NOT EXISTS sale_returns (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id UUID REFERENCES orders(id) NOT NULL,
      idempotency_key VARCHAR(100) UNIQUE NOT NULL,
      refund_method VARCHAR(20) NOT NULL,
      refund_amount NUMERIC(12, 2) NOT NULL CHECK (refund_amount >= 0),
      cash_session_id UUID REFERENCES cash_sessions(id),
      reason TEXT,
      created_by_user_id UUID REFERENCES users(id),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sale_returns_order ON sale_returns (order_id);
    CREATE INDEX IF NOT EXISTS idx_sale_returns_cash_session ON sale_returns (cash_session_id) WHERE cash_session_id IS NOT NULL;
    CREATE TABLE IF NOT EXISTS sale_return_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      return_id UUID REFERENCES sale_returns(id) ON DELETE CASCADE NOT NULL,
      order_item_id UUID REFERENCES order_items(id) NOT NULL,
      variant_id UUID REFERENCES product_variants(id) NOT NULL,
      quantity INT NOT NULL CHECK (quantity > 0),
      amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
      sellable BOOLEAN NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sale_return_items_order_item ON sale_return_items (order_item_id);
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS payment_refund_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      payment_id UUID REFERENCES payments(id) ON DELETE CASCADE NOT NULL,
      order_id UUID REFERENCES orders(id) NOT NULL,
      kind VARCHAR(20) NOT NULL,
      amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
      -- NULL solo en devoluciones anteriores a esta versi\xF3n cuya fecha nunca se registr\xF3: no se inventa
      effective_at TIMESTAMP WITH TIME ZONE,
      -- PROVEEDOR (la inform\xF3 Mercado Pago) \xB7 REGISTRO (fecha en que el sistema lo supo) \xB7 DESCONOCIDA (hist\xF3rico sin fecha)
      date_source VARCHAR(20) NOT NULL,
      external_refund_id VARCHAR(64),
      recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_refund_events_external
      ON payment_refund_events (payment_id, external_refund_id) WHERE external_refund_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_payment_refund_events_effective ON payment_refund_events (effective_at);
    CREATE INDEX IF NOT EXISTS idx_payment_refund_events_payment ON payment_refund_events (payment_id);
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS installation_identity (
      singleton BOOLEAN PRIMARY KEY DEFAULT true CHECK (singleton),
      installation_id UUID NOT NULL DEFAULT gen_random_uuid(),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
    INSERT INTO installation_identity (singleton) VALUES (true) ON CONFLICT (singleton) DO NOTHING;
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS password_recovery_tokens (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
      token_hash VARCHAR(64) NOT NULL UNIQUE,
      expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
      used_at TIMESTAMP WITH TIME ZONE,
      revoked BOOLEAN NOT NULL DEFAULT false,
      created_ip VARCHAR(64),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_password_recovery_tokens_user ON password_recovery_tokens (user_id);
  `),await e.query(`
    ALTER TABLE app_settings
      ADD COLUMN IF NOT EXISTS fiscal_enabled BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS fiscal_environment VARCHAR(20) NOT NULL DEFAULT 'homologacion',
      ADD COLUMN IF NOT EXISTS fiscal_cuit VARCHAR(11),
      ADD COLUMN IF NOT EXISTS fiscal_legal_name VARCHAR(150),
      ADD COLUMN IF NOT EXISTS fiscal_tax_condition VARCHAR(30),
      ADD COLUMN IF NOT EXISTS fiscal_address VARCHAR(200),
      ADD COLUMN IF NOT EXISTS fiscal_gross_income VARCHAR(30),
      ADD COLUMN IF NOT EXISTS fiscal_activity_start VARCHAR(10),
      ADD COLUMN IF NOT EXISTS fiscal_point_of_sale INTEGER,
      ADD COLUMN IF NOT EXISTS fiscal_vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 21,
      ADD COLUMN IF NOT EXISTS fiscal_certificates JSONB NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS fiscal_last_test JSONB;

    CREATE TABLE IF NOT EXISTS fiscal_invoices (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id UUID REFERENCES orders(id) NOT NULL,
      kind VARCHAR(20) NOT NULL,
      environment VARCHAR(20) NOT NULL,
      issuer_cuit VARCHAR(11) NOT NULL,
      point_of_sale INTEGER NOT NULL,
      voucher_type INTEGER NOT NULL,
      number INTEGER NOT NULL,
      status VARCHAR(20) NOT NULL,
      issue_date VARCHAR(8) NOT NULL,
      cae VARCHAR(14),
      cae_due_date VARCHAR(8),
      receiver_tax_condition VARCHAR(30) NOT NULL,
      receiver_doc_type INTEGER NOT NULL,
      receiver_doc_number VARCHAR(11) NOT NULL,
      receiver_name VARCHAR(150) NOT NULL,
      receiver_address VARCHAR(200),
      sale_condition VARCHAR(60),
      total NUMERIC(14, 2) NOT NULL,
      net NUMERIC(14, 2) NOT NULL,
      vat NUMERIC(14, 2) NOT NULL,
      vat_rate NUMERIC(5, 2),
      issuer_snapshot JSONB NOT NULL,
      items_snapshot JSONB NOT NULL,
      associated_invoice_id UUID,
      voided_by_id UUID,
      messages JSONB NOT NULL DEFAULT '[]'::jsonb,
      raw_response TEXT,
      created_by_user_id UUID REFERENCES users(id),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      authorized_at TIMESTAMP WITH TIME ZONE
    );

    -- Un n\xFAmero de comprobante no se usa dos veces (los rechazados no consumen n\xFAmero)
    CREATE UNIQUE INDEX IF NOT EXISTS uq_fiscal_invoices_number
      ON fiscal_invoices (environment, issuer_cuit, point_of_sale, voucher_type, number)
      WHERE status <> 'REJECTED';
    -- Una sola factura vigente por pedido (la anulada con nota de cr\xE9dito deja de contar)
    CREATE UNIQUE INDEX IF NOT EXISTS uq_fiscal_invoices_order
      ON fiscal_invoices (order_id, environment)
      WHERE kind = 'INVOICE' AND status <> 'REJECTED' AND voided_by_id IS NULL;
    -- Una sola nota de cr\xE9dito por factura
    CREATE UNIQUE INDEX IF NOT EXISTS uq_fiscal_invoices_credit_note
      ON fiscal_invoices (associated_invoice_id)
      WHERE kind = 'CREDIT_NOTE' AND status <> 'REJECTED';
    CREATE INDEX IF NOT EXISTS idx_fiscal_invoices_order ON fiscal_invoices (order_id);
    CREATE INDEX IF NOT EXISTS idx_fiscal_invoices_created ON fiscal_invoices (created_at DESC);
  `),await e.query(`
    ALTER TABLE sale_returns ADD COLUMN IF NOT EXISTS refund_status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED';
    ALTER TABLE sale_returns ADD COLUMN IF NOT EXISTS refund_reference VARCHAR(120);
    ALTER TABLE sale_returns ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMP WITH TIME ZONE;
    ALTER TABLE sale_returns ADD COLUMN IF NOT EXISTS refunded_by_user_id UUID REFERENCES users(id);
    ALTER TABLE sale_returns ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE;
    ALTER TABLE sale_returns ADD COLUMN IF NOT EXISTS approved_by_user_id UUID REFERENCES users(id);
    ALTER TABLE sale_returns ADD COLUMN IF NOT EXISTS rejected_reason TEXT;
    UPDATE sale_returns SET refunded_at = created_at, approved_at = created_at
     WHERE refund_status = 'COMPLETED' AND refunded_at IS NULL;
    DO $$ BEGIN
      ALTER TABLE sale_returns ADD CONSTRAINT chk_sale_returns_refund_status
        CHECK (refund_status IN ('REQUESTED', 'PENDING_PAYMENT', 'COMPLETED', 'REJECTED'));
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    CREATE INDEX IF NOT EXISTS idx_sale_returns_open ON sale_returns (refund_status, created_at)
      WHERE refund_status IN ('REQUESTED', 'PENDING_PAYMENT');
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS expenses (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      idempotency_key VARCHAR(100) UNIQUE NOT NULL,
      expense_date DATE NOT NULL,
      category VARCHAR(20) NOT NULL CHECK (category IN ('COMMERCIAL', 'OPERATING', 'PAYMENT_FEE', 'TAX', 'OTHER')),
      description VARCHAR(200) NOT NULL,
      amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
      payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('CASH', 'TRANSFER', 'OTHER')),
      created_by_user_id UUID REFERENCES users(id),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      voided_at TIMESTAMP WITH TIME ZONE,
      voided_by_user_id UUID REFERENCES users(id),
      void_reason VARCHAR(300)
    );
    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (expense_date) WHERE voided_at IS NULL;
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS backup_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      enabled BOOLEAN NOT NULL DEFAULT FALSE,
      frequency VARCHAR(10) NOT NULL DEFAULT 'DAILY' CHECK (frequency IN ('DAILY', 'WEEKLY')),
      hour SMALLINT NOT NULL DEFAULT 3 CHECK (hour BETWEEN 0 AND 23),
      weekday SMALLINT NOT NULL DEFAULT 0 CHECK (weekday BETWEEN 0 AND 6),
      retention SMALLINT NOT NULL DEFAULT 7 CHECK (retention BETWEEN 1 AND 60),
      destination VARCHAR(10) NOT NULL DEFAULT 'VOLUME' CHECK (destination IN ('VOLUME', 'S3')),
      s3_endpoint VARCHAR(300),
      s3_region VARCHAR(60),
      s3_bucket VARCHAR(100),
      s3_prefix VARCHAR(100) NOT NULL DEFAULT 'respaldos/',
      s3_access_key_id VARCHAR(200),
      s3_secret_sealed TEXT,
      s3_force_path_style BOOLEAN NOT NULL DEFAULT FALSE,
      passphrase_sealed TEXT,
      enabled_at TIMESTAMP WITH TIME ZONE,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_by_user_id UUID REFERENCES users(id),
      last_attempt_at TIMESTAMP WITH TIME ZONE,
      last_success_at TIMESTAMP WITH TIME ZONE,
      last_status VARCHAR(10) CHECK (last_status IN ('OK', 'FAILED')),
      last_error VARCHAR(400),
      last_file VARCHAR(200),
      last_sha256 VARCHAR(64),
      last_size_bytes BIGINT,
      consecutive_failures INTEGER NOT NULL DEFAULT 0
    );
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS tenants (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      slug VARCHAR(63) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'),
      name VARCHAR(150) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
    INSERT INTO tenants (slug, name) SELECT 'principal', 'Comercio principal' WHERE NOT EXISTS (SELECT 1 FROM tenants);

    -- Comercio que declar\xF3 la conexi\xF3n (NULL si no declar\xF3 ninguno: no ve nada)
    CREATE OR REPLACE FUNCTION app_current_tenant() RETURNS uuid LANGUAGE sql STABLE AS $fn$
      SELECT nullif(current_setting('app.tenant_id', true), '')::uuid
    $fn$;

    -- Valor por omisi\xF3n de tenant_id. Una sesi\xF3n que nunca declar\xF3 comercio (una versi\xF3n anterior del sistema durante la
    -- actualizaci\xF3n, o la consola) solo recibe uno si la base tiene exactamente un comercio; si no, el alta falla.
    CREATE OR REPLACE FUNCTION app_tenant_default() RETURNS uuid LANGUAGE sql STABLE AS $fn$
      SELECT CASE
        WHEN current_setting('app.tenant_id', true) IS NULL
          THEN (SELECT CASE WHEN count(*) = 1 THEN (array_agg(id))[1] END FROM tenants)
        ELSE nullif(current_setting('app.tenant_id', true), '')::uuid
      END
    $fn$;

    -- Contadores propios de cada comercio (n\xFAmero de pedido A-1001, A-1002\u2026)
    CREATE TABLE IF NOT EXISTS tenant_counters (
      tenant_id UUID NOT NULL DEFAULT app_tenant_default(),
      name VARCHAR(50) NOT NULL,
      next_value BIGINT NOT NULL,
      PRIMARY KEY (tenant_id, name)
    );
  `),await e.query(`
    CREATE TABLE IF NOT EXISTS tenant_domains (
      domain TEXT PRIMARY KEY CHECK (domain = lower(domain) AND domain ~ '^[a-z0-9.-]+$'),
      tenant_id UUID NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
      status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONNECTED')),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    );
    -- Una versi\xF3n anterior (vuelta atr\xE1s) la habr\xEDa tratado como tabla de un comercio y le habr\xEDa puesto el candado:
    -- se le quita, porque la tienen que poder leer todos los pedidos antes de saber de qu\xE9 comercio son.
    DROP POLICY IF EXISTS tenant_isolation ON tenant_domains;
    ALTER TABLE tenant_domains NO FORCE ROW LEVEL SECURITY;
    ALTER TABLE tenant_domains DISABLE ROW LEVEL SECURITY;
  `),await e.query(`
    DO $mt$
    DECLARE
      t text;
      principal uuid;
    BEGIN
      SELECT id INTO principal FROM tenants ORDER BY created_at, id LIMIT 1;
      FOR t IN
        SELECT tablename FROM pg_tables
         WHERE schemaname = 'public'
           AND tablename NOT IN (${U.map(E=>`'${E}'`).join(", ")})
         ORDER BY tablename
      LOOP
        EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS tenant_id UUID', t);
        EXECUTE format('UPDATE %I SET tenant_id = $1 WHERE tenant_id IS NULL', t) USING principal;
        EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id SET DEFAULT app_tenant_default()', t);
        EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id SET NOT NULL', t);
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t || '_tenant_fk') THEN
          EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (tenant_id) REFERENCES tenants(id)', t, t || '_tenant_fk');
        END IF;
        EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (tenant_id)', 'idx_' || t || '_tenant', t);
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'tenant_isolation') THEN
          EXECUTE format(
            'CREATE POLICY tenant_isolation ON %I USING (tenant_id = app_current_tenant()) WITH CHECK (tenant_id = app_current_tenant())', t);
        END IF;
      END LOOP;
    END
    $mt$;
  `),await e.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_email ON users (tenant_id, email);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_products_tenant_sku_base ON products (tenant_id, sku_base);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_variants_tenant_sku ON product_variants (tenant_id, sku);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_variants_tenant_barcode ON product_variants (tenant_id, barcode) WHERE barcode IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_variants_tenant_pack_barcode ON product_variants (tenant_id, pack_barcode) WHERE pack_barcode IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_tenant_phone ON customers (tenant_id, phone_number);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_tenant_code ON orders (tenant_id, order_code);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_tenant_idempotency ON payments (tenant_id, idempotency_key);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_webhook_events_tenant_event ON webhook_events (tenant_id, provider, external_event_id);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_conversations_tenant_chat ON conversations (tenant_id, external_chat_id);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_conversation_messages_tenant_external ON conversation_messages (tenant_id, external_message_id);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_types_tenant_slug ON product_types (tenant_id, slug);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_attribute_definitions_tenant_slug ON attribute_definitions (tenant_id, slug);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_push_subscriptions_tenant_endpoint ON push_subscriptions (tenant_id, endpoint);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_push_notifications_log_tenant_message ON push_notifications_log (tenant_id, message_id);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_sessions_tenant_open ON cash_sessions (tenant_id) WHERE closed_at IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_sale_returns_tenant_idempotency ON sale_returns (tenant_id, idempotency_key);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_expenses_tenant_idempotency ON expenses (tenant_id, idempotency_key);

    -- Claves primarias que eran un nombre fijo pasan a ser (comercio, nombre)
    DO $pk$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'encrypted_secrets_tenant_pkey') THEN
        ALTER TABLE encrypted_secrets DROP CONSTRAINT IF EXISTS encrypted_secrets_pkey;
        ALTER TABLE encrypted_secrets ADD CONSTRAINT encrypted_secrets_tenant_pkey PRIMARY KEY (tenant_id, key_name);
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tiktok_conversations_tenant_pkey') THEN
        ALTER TABLE tiktok_conversations DROP CONSTRAINT IF EXISTS tiktok_conversations_pkey;
        ALTER TABLE tiktok_conversations ADD CONSTRAINT tiktok_conversations_tenant_pkey PRIMARY KEY (tenant_id, contact_key);
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'backup_settings_tenant_pkey') THEN
        ALTER TABLE backup_settings DROP CONSTRAINT IF EXISTS backup_settings_pkey;
        ALTER TABLE backup_settings ADD CONSTRAINT backup_settings_tenant_pkey PRIMARY KEY (tenant_id);
      END IF;
    END $pk$;

    -- Compatibilidad con la versi\xF3n anterior: mientras haya UN solo comercio quedan tambi\xE9n las reglas globales de
    -- antes (mismo nombre que ten\xEDan), as\xED la versi\xF3n anterior puede volver a arrancar sobre esta base si hay que
    -- revertir una actualizaci\xF3n. Al dar de alta el segundo comercio se quitan solas (disparador sobre tenants).
    CREATE OR REPLACE FUNCTION mt_legacy_uniques(p_keep boolean) RETURNS void LANGUAGE plpgsql AS $fn$
    DECLARE
      r record;
    BEGIN
      FOR r IN SELECT * FROM (VALUES
        ('users', 'users_email_key', '(email)'),
        ('products', 'products_sku_base_key', '(sku_base)'),
        ('product_variants', 'product_variants_sku_key', '(sku)'),
        ('product_variants', 'uq_product_variants_barcode', '(barcode) WHERE barcode IS NOT NULL'),
        ('product_variants', 'uq_product_variants_pack_barcode', '(pack_barcode) WHERE pack_barcode IS NOT NULL'),
        ('customers', 'customers_phone_number_key', '(phone_number)'),
        ('orders', 'orders_order_code_key', '(order_code)'),
        ('payments', 'payments_idempotency_key_key', '(idempotency_key)'),
        ('webhook_events', 'uq_provider_event', '(provider, external_event_id)'),
        ('conversations', 'conversations_external_chat_id_key', '(external_chat_id)'),
        ('conversation_messages', 'conversation_messages_external_message_id_key', '(external_message_id)'),
        ('product_types', 'product_types_slug_key', '(slug)'),
        ('attribute_definitions', 'attribute_definitions_slug_key', '(slug)'),
        ('push_subscriptions', 'push_subscriptions_endpoint_key', '(endpoint)'),
        ('push_notifications_log', 'push_notifications_log_message_id_key', '(message_id)'),
        ('cash_sessions', 'uq_cash_sessions_open', '((true)) WHERE closed_at IS NULL'),
        ('sale_returns', 'sale_returns_idempotency_key_key', '(idempotency_key)'),
        ('expenses', 'expenses_idempotency_key_key', '(idempotency_key)'),
        ('encrypted_secrets', 'encrypted_secrets_legacy_key_name', '(key_name)'),
        ('tiktok_conversations', 'tiktok_conversations_legacy_contact_key', '(contact_key)'),
        ('backup_settings', 'backup_settings_legacy_id', '(id)')
      ) AS v(tbl, idx, def) LOOP
        IF p_keep THEN
          IF to_regclass('public.' || r.idx) IS NULL THEN
            EXECUTE format('CREATE UNIQUE INDEX %I ON %I %s', r.idx, r.tbl, r.def);
          END IF;
        ELSIF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = r.idx AND conrelid = to_regclass('public.' || r.tbl)) THEN
          EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', r.tbl, r.idx);
        ELSE
          EXECUTE format('DROP INDEX IF EXISTS %I', r.idx);
        END IF;
      END LOOP;
    END
    $fn$;
    SELECT mt_legacy_uniques((SELECT count(*) FROM tenants) <= 1);

    CREATE OR REPLACE FUNCTION mt_tenants_after_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
      SET search_path = public AS $fn$
    BEGIN
      IF (SELECT count(*) FROM tenants) > 1 THEN
        PERFORM mt_legacy_uniques(false);
      END IF;
      RETURN NULL;
    END
    $fn$;
    DROP TRIGGER IF EXISTS trg_tenants_legacy_uniques ON tenants;
    CREATE TRIGGER trg_tenants_legacy_uniques AFTER INSERT ON tenants
      FOR EACH STATEMENT EXECUTE FUNCTION mt_tenants_after_insert();

    -- El contador de pedidos del comercio principal sigue donde qued\xF3 la secuencia anterior
    INSERT INTO tenant_counters (tenant_id, name, next_value)
    SELECT t.id, 'order_code', (SELECT CASE WHEN is_called THEN last_value + 1 ELSE last_value END FROM order_code_seq)
      FROM tenants t ORDER BY t.created_at, t.id LIMIT 1
    ON CONFLICT (tenant_id, name) DO UPDATE
      SET next_value = GREATEST(tenant_counters.next_value, EXCLUDED.next_value)
      WHERE (SELECT count(*) FROM tenants) = 1;
  `),await e.query(`
    CREATE OR REPLACE FUNCTION seed_tenant_catalog(p_tenant uuid) RETURNS void LANGUAGE plpgsql AS $fn$
    BEGIN
${R}
    END
    $fn$;

    SELECT seed_tenant_catalog(id) FROM tenants;
  `),await e.query(`
${p}
  `),await e.query(`
${S}
  `),await e.query(`
    DO $role$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mayoristas_app') THEN
        CREATE ROLE mayoristas_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
      END IF;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'Sin permiso para crear el rol mayoristas_app: el candado se aplica igual al due\xF1o de las tablas.';
    END $role$;

    DO $grant$ BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mayoristas_app') THEN
        GRANT USAGE ON SCHEMA public TO mayoristas_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO mayoristas_app;
        REVOKE INSERT, UPDATE, DELETE ON tenants, tenant_domains, installation_identity FROM mayoristas_app;
        -- El control de versiones de la base es solo del arranque (en una base nueva todav\xEDa no existe)
        IF to_regclass('public.schema_migrations') IS NOT NULL THEN
          REVOKE ALL ON schema_migrations FROM mayoristas_app;
        END IF;
        GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO mayoristas_app;
        GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO mayoristas_app;
      END IF;
    END $grant$;
  `)}const U=["schema_migrations","installation_identity","tenants","tenant_domains","__mayoristas_test_marker"],R=`
    -- Atributos est\xE1ndar
    INSERT INTO attribute_definitions (tenant_id, slug, name, attribute_type, default_options)
    VALUES 
      (p_tenant, 'talle-alfabetico', 'Talle Alfab\xE9tico', 'SELECT', '["XS", "S", "M", "L", "XL", "XXL", "XXXL", "4XL", "5XL"]'::jsonb),
      (p_tenant, 'talle-numerico-indumentaria', 'Talle Num\xE9rico Indumentaria', 'SELECT', '["1", "2", "3", "4", "5", "6", "7", "8"]'::jsonb),
      (p_tenant, 'talle-jean-arg', 'Talle Jean ARG', 'SELECT', '["34", "36", "38", "40", "42", "44", "46", "48", "50", "52", "54", "56", "58", "60"]'::jsonb),
      (p_tenant, 'contorno-corpino', 'Contorno Corpi\xF1o', 'SELECT', '["85", "90", "95", "100", "105", "110", "115", "120", "125", "130"]'::jsonb),
      (p_tenant, 'copa-corpino', 'Copa Corpi\xF1o', 'SELECT', '["A", "B", "C", "D", "DD", "E", "F"]'::jsonb),
      (p_tenant, 'calzado-arg', 'N\xFAmero Calzado ARG', 'SELECT', '["34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46"]'::jsonb),
      (p_tenant, 'medida-blanqueria', 'Medida Blanquer\xEDa', 'SELECT', '["1 Plaza", "1\xBD Plaza", "Twin", "2 Plazas", "2\xBD Plazas", "Queen", "King", "Super King"]'::jsonb),
      (p_tenant, 'color', 'Color', 'COLOR', '[]'::jsonb),
      (p_tenant, 'ancho-dtf', 'Ancho Film DTF', 'SELECT', '["30cm", "60cm", "120cm"]'::jsonb),
      (p_tenant, 'presentacion-tinta', 'Presentaci\xF3n Tinta DTF', 'SELECT', '["100ml", "250ml", "500ml", "1000ml"]'::jsonb)
    ON CONFLICT (tenant_id, slug) DO NOTHING;

    -- Product Types est\xE1ndar
    INSERT INTO product_types (tenant_id, slug, name, business_segment, icon, description, sort_order)
    VALUES
      (p_tenant, 'remera', 'Remera', 'Hombre/Mujer', 'Shirt', 'Remeras mangas cortas, largas, musculosas', 1),
      (p_tenant, 'buzo', 'Buzo', 'Hombre/Mujer', 'Layers', 'Buzos hoodie, cuello redondo, canguro', 2),
      (p_tenant, 'campera', 'Campera', 'Hombre/Mujer', 'Shield', 'Camperas de abrigo, rompevientos, inflables', 3),
      (p_tenant, 'jean', 'Jean / Pantal\xF3n', 'Hombre/Mujer', 'Tag', 'Jeans denim, pantalones chinos, babuchas', 4),
      (p_tenant, 'short', 'Short / Bermuda', 'Hombre/Mujer', 'Scissors', 'Shorts deportivos, bermudas de vestir', 5),
      (p_tenant, 'corpino', 'Corpi\xF1o', 'Lencer\xEDa', 'Heart', 'Corpi\xF1os con aro, bralettes, reductores', 6),
      (p_tenant, 'bombacha', 'Bombacha / Colaless', 'Lencer\xEDa', 'Sparkles', 'Bombachas vedetinas, colaless, culottes', 7),
      (p_tenant, 'conjunto-lenceria', 'Conjunto Lencer\xEDa', 'Lencer\xEDa', 'Package', 'Conjuntos armados corpi\xF1o + bombacha', 8),
      (p_tenant, 'calzado', 'Calzado / Zapatilla', 'Calzado', 'Footprints', 'Zapatillas deportivas, urbanas, zapatos', 9),
      (p_tenant, 'sabanas', 'S\xE1banas / Blanquer\xEDa', 'Blanquer\xEDa', 'Bed', 'Juegos de s\xE1banas, fundas de almohada', 10),
      (p_tenant, 'acolchado', 'Acolchado / Edred\xF3n', 'Blanquer\xEDa', 'Wind', 'Acolchados de pluma, sint\xE9ticos, frazadas', 11),
      (p_tenant, 'toallon', 'Toall\xF3n / Toallas', 'Blanquer\xEDa', 'Smile', 'Juegos de toalla y toall\xF3n hotelero', 12),
      (p_tenant, 'film-dtf', 'Film DTF', 'Insumos textiles / DTF', 'Film', 'Rollos de film para estampa por transferencia DTF', 13),
      (p_tenant, 'tinta-dtf', 'Tinta DTF', 'Insumos textiles / DTF', 'Droplet', 'Tintas CMYK y Blanca para DTF', 14),
      (p_tenant, 'insumo-textil', 'Insumo Textil', 'Insumos textiles / DTF', 'Box', 'Hilos, etiquetas, el\xE1sticos, cierres', 15),
      (p_tenant, 'accesorio', 'Accesorio / Complemento', 'Accesorios', 'Watch', 'Cinturones, gorras, medias, pa\xF1uelos', 16),
      (p_tenant, 'personalizado', 'Otro / Personalizado', 'Otro', 'PlusCircle', 'Cualquier producto con atributos a medida', 99)
    ON CONFLICT (tenant_id, slug) DO NOTHING;
  

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 1
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug IN ('remera', 'buzo', 'campera', 'short') AND ad.slug = 'color'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 2
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug IN ('remera', 'buzo', 'campera', 'short') AND ad.slug = 'talle-alfabetico'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 1
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'jean' AND ad.slug = 'color'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 2
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'jean' AND ad.slug = 'talle-jean-arg'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 1
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'corpino' AND ad.slug = 'color'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 2
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'corpino' AND ad.slug = 'contorno-corpino'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, false, 3
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'corpino' AND ad.slug = 'copa-corpino'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 1
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'calzado' AND ad.slug = 'color'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 2
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'calzado' AND ad.slug = 'calzado-arg'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 1
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug IN ('sabanas', 'acolchado') AND ad.slug = 'medida-blanqueria'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 1
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'film-dtf' AND ad.slug = 'ancho-dtf'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 1
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'tinta-dtf' AND ad.slug = 'color'
    ON CONFLICT DO NOTHING;

    INSERT INTO product_type_attributes (tenant_id, product_type_id, attribute_definition_id, is_required, sort_order)
    SELECT p_tenant, pt.id, ad.id, true, 2
    FROM product_types pt, attribute_definitions ad
    WHERE pt.tenant_id = p_tenant AND ad.tenant_id = p_tenant AND pt.slug = 'tinta-dtf' AND ad.slug = 'presentacion-tinta'
    ON CONFLICT DO NOTHING;
  `,p=`
    INSERT INTO product_images (tenant_id, product_id, storage_key, url, alt_text, sort_order, is_primary)
    SELECT p.tenant_id, p.id,
           elem.url,
           elem.url,
           p.name,
           (elem.ord - 1)::int,
           (elem.ord = 1)
    FROM products p,
         jsonb_array_elements_text(p.images) WITH ORDINALITY AS elem(url, ord)
    WHERE jsonb_array_length(p.images) > 0
      AND NOT EXISTS (
        SELECT 1 FROM product_images pi WHERE pi.product_id = p.id
      )
    ON CONFLICT DO NOTHING;
  `,S=`
    WITH pending AS (
      SELECT p.tenant_id, p.id, p.order_id, p.status, p.raw_payload,
             CASE WHEN p.status IN ('REFUNDED', 'CHARGED_BACK') THEN p.transaction_amount
                  WHEN p.status = 'PARTIALLY_REFUNDED' THEN LEAST(p.refunded_amount, p.transaction_amount)
                  ELSE 0 END AS refunded
        FROM payments p
       WHERE p.status IN ('REFUNDED', 'PARTIALLY_REFUNDED', 'CHARGED_BACK')
         AND NOT EXISTS (SELECT 1 FROM payment_refund_events e WHERE e.payment_id = p.id)
    ),
    detailed AS (
      INSERT INTO payment_refund_events (tenant_id, payment_id, order_id, kind, amount, effective_at, date_source, external_refund_id)
      SELECT pending.tenant_id, pending.id, pending.order_id, 'REFUND', (r->>'amount')::numeric(12, 2), (r->>'date_created')::timestamptz, 'PROVEEDOR', LEFT(r->>'id', 64)
        FROM pending, jsonb_array_elements(CASE WHEN jsonb_typeof(pending.raw_payload->'refunds') = 'array' THEN pending.raw_payload->'refunds' ELSE '[]'::jsonb END) AS r
       WHERE pending.status <> 'CHARGED_BACK'
         AND r->>'id' IS NOT NULL
         AND (r->>'amount') ~ '^[0-9]+([.][0-9]+)?$' AND (r->>'amount')::numeric > 0
         AND (r->>'date_created') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}'
      RETURNING payment_id, amount
    ),
    covered AS (SELECT payment_id, SUM(amount) AS total FROM detailed GROUP BY payment_id)
    INSERT INTO payment_refund_events (tenant_id, payment_id, order_id, kind, amount, effective_at, date_source)
    SELECT pending.tenant_id, pending.id, pending.order_id, CASE WHEN pending.status = 'CHARGED_BACK' THEN 'CHARGEBACK' ELSE 'REFUND' END,
           pending.refunded - COALESCE(covered.total, 0), NULL, 'DESCONOCIDA'
      FROM pending LEFT JOIN covered ON covered.payment_id = pending.id
     WHERE pending.refunded - COALESCE(covered.total, 0) > 0.005;
  `;export{U as SYSTEM_TABLES,l as runMigrations};
