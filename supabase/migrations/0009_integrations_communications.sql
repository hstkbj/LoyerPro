-- ==============================================================================
-- 0009 : intégrations (SMTP, Twilio, Web Push), communications et notifications push
-- À exécuter dans Supabase > SQL Editor. Idempotent.
-- ==============================================================================

-- 1. Réglages d'intégration (contiennent des secrets : AUCUN accès depuis le navigateur,
--    uniquement via le serveur avec la clé service_role).
CREATE TABLE IF NOT EXISTS public.integration_settings (
  key TEXT PRIMARY KEY CHECK (key IN ('smtp', 'twilio', 'push')),
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
ALTER TABLE public.integration_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.integration_settings FROM anon, authenticated;

-- 2. Abonnements aux notifications push (un par appareil / navigateur)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
CREATE INDEX IF NOT EXISTS idx_push_subs_user ON public.push_subscriptions (user_id);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Superadmin consulte les abonnements push" ON public.push_subscriptions;
CREATE POLICY "Superadmin consulte les abonnements push" ON public.push_subscriptions
  FOR SELECT USING (public.is_superadmin());
-- Les écritures passent par le serveur (service_role).

-- 3. Journal des messages SMS / WhatsApp / push envoyés
CREATE TABLE IF NOT EXISTS public.message_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'whatsapp', 'push', 'email')),
  recipient TEXT NOT NULL,
  preview TEXT,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  error TEXT,
  provider_id TEXT,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  campaign_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
CREATE INDEX IF NOT EXISTS idx_message_logs_created ON public.message_logs (created_at DESC);
ALTER TABLE public.message_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Superadmin consulte le journal des messages" ON public.message_logs;
CREATE POLICY "Superadmin consulte le journal des messages" ON public.message_logs
  FOR SELECT USING (public.is_superadmin());

-- 4. Campagnes de communication envoyées par le superadmin
CREATE TABLE IF NOT EXISTS public.communication_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'whatsapp', 'push', 'email')),
  audience TEXT NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
ALTER TABLE public.communication_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Superadmin consulte les campagnes" ON public.communication_campaigns;
CREATE POLICY "Superadmin consulte les campagnes" ON public.communication_campaigns
  FOR SELECT USING (public.is_superadmin());
