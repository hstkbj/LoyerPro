-- 0028 — Rapports de gestion locative (annuel, sur mesure, locataire) : figés, numérotés, vérifiables.
-- À exécuter dans l'éditeur SQL de Supabase (après 0027). Rejouable sans risque.

CREATE SEQUENCE IF NOT EXISTS public.report_number_seq START 1000;

CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number TEXT NOT NULL UNIQUE,
  verify_code TEXT NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 18),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,   -- propriétaire du patrimoine
  tenant_account_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,  -- compte locataire (rapport côté locataire)
  tenant_id UUID,
  property_id UUID,
  kind TEXT NOT NULL CHECK (kind IN ('annual', 'period', 'property', 'tenant', 'lease_end', 'tenant_annual', 'tenant_period')),
  title TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  automatic BOOLEAN NOT NULL DEFAULT FALSE,
  snapshot JSONB NOT NULL,
  content_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reports_user ON public.reports (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_tenant_account ON public.reports (tenant_account_id, created_at DESC);
-- Un seul rapport annuel automatique par propriétaire et par année
CREATE UNIQUE INDEX IF NOT EXISTS uq_reports_auto_annual ON public.reports (user_id, period_start) WHERE automatic AND kind = 'annual';

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire lit ses rapports" ON public.reports;
CREATE POLICY "Propriétaire lit ses rapports" ON public.reports FOR SELECT
  USING ((auth.uid() = user_id AND tenant_account_id IS NULL) OR auth.uid() = tenant_account_id);
DROP POLICY IF EXISTS "Délégué lit les rapports" ON public.reports;
CREATE POLICY "Délégué lit les rapports" ON public.reports FOR SELECT
  USING (tenant_account_id IS NULL AND public.is_delegate_of(user_id));
-- Aucune politique INSERT / UPDATE / DELETE : les rapports sont créés par le serveur uniquement.

CREATE OR REPLACE FUNCTION public.forbid_change_report() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Un rapport généré ne peut ni être modifié ni être supprimé : générez-en un nouveau.';
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_report_immutable ON public.reports;
CREATE TRIGGER trg_report_immutable BEFORE UPDATE OR DELETE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.forbid_change_report();

-- Numéro unique RAP-2026-DH-1001
CREATE OR REPLACE FUNCTION public.next_report_number(p_year INT) RETURNS TEXT AS $$
  SELECT 'RAP-' || p_year || '-DH-' || nextval('public.report_number_seq')::text;
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION public.next_report_number(INT) FROM PUBLIC, anon, authenticated;

-- Vérification publique : authenticité seulement (jamais de montants ni de nom complet)
CREATE OR REPLACE FUNCTION public.verify_report(p_code TEXT)
RETURNS TABLE (number TEXT, owner_masked TEXT, created_at TIMESTAMPTZ, title TEXT, period_start DATE, period_end DATE, content_hash TEXT, authentic BOOLEAN) AS $$
  SELECT r.number,
         COALESCE(left(split_part(p.full_name, ' ', 1), 1) || '. ' || CASE WHEN position(' ' in p.full_name) > 0 THEN left(regexp_replace(p.full_name, '^.* ', ''), 1) || '***' ELSE '***' END, '***'),
         r.created_at, r.title, r.period_start, r.period_end, left(r.content_hash, 16), TRUE
    FROM public.reports r LEFT JOIN public.profiles p ON p.id = r.user_id
   WHERE r.verify_code = lower(trim(p_code)) LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;
GRANT EXECUTE ON FUNCTION public.verify_report(TEXT) TO anon, authenticated;
