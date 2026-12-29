-- 0026 — Prix d'achat, photos d'interventions, signature du bail, personnes déléguées
-- À exécuter dans l'éditeur SQL de Supabase (après 0025). Rejouable sans risque.

-- 1. Prix d'achat (rentabilité) -------------------------------------------------------
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS purchase_price NUMERIC;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS latitude NUMERIC;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS longitude NUMERIC;

-- 2. Photos liées à une intervention --------------------------------------------------
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS intervention_id UUID REFERENCES public.interventions(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_documents_intervention ON public.documents (intervention_id);

-- 3. Signature électronique du bail ---------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lease_signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  signer_role TEXT NOT NULL CHECK (signer_role IN ('owner', 'tenant')),
  signer_name TEXT NOT NULL,
  signature_png TEXT NOT NULL,
  document_hash TEXT NOT NULL,
  user_agent TEXT,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_lease_signatures_contract ON public.lease_signatures (contract_id);
ALTER TABLE public.lease_signatures ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire lit les signatures" ON public.lease_signatures;
CREATE POLICY "Propriétaire lit les signatures" ON public.lease_signatures
  FOR SELECT USING (auth.uid() = user_id OR public.is_superadmin() OR (property_id IS NOT NULL AND public.manages_property(property_id)));
DROP POLICY IF EXISTS "Propriétaire ajoute une signature" ON public.lease_signatures;
CREATE POLICY "Propriétaire ajoute une signature" ON public.lease_signatures
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.forbid_change_signature() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Une signature enregistrée ne peut ni être modifiée ni être supprimée.';
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_signature_immutable ON public.lease_signatures;
CREATE TRIGGER trg_signature_immutable BEFORE UPDATE OR DELETE ON public.lease_signatures
  FOR EACH ROW EXECUTE FUNCTION public.forbid_change_signature();

DROP TRIGGER IF EXISTS trg_log_activity ON public.lease_signatures;
CREATE TRIGGER trg_log_activity AFTER INSERT ON public.lease_signatures
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();

-- 4. Personnes déléguées (accès en lecture seule) --------------------------------------
CREATE TABLE IF NOT EXISTS public.delegates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  delegate_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  UNIQUE (owner_id, delegate_id)
);
ALTER TABLE public.delegates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Délégation visible des deux parties" ON public.delegates;
CREATE POLICY "Délégation visible des deux parties" ON public.delegates
  FOR SELECT USING (auth.uid() = owner_id OR auth.uid() = delegate_id OR public.is_superadmin());
-- Aucune politique INSERT / UPDATE / DELETE : tout passe par les fonctions ci-dessous.

CREATE OR REPLACE FUNCTION public.is_delegate_of(p_owner UUID) RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM public.delegates d WHERE d.owner_id = p_owner AND d.delegate_id = auth.uid() AND d.revoked_at IS NULL);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_delegate_of_text(p_owner TEXT) RETURNS BOOLEAN AS $$
  SELECT p_owner ~ '^[0-9a-fA-F-]{36}$' AND public.is_delegate_of(p_owner::uuid);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.add_delegate(p_identifier TEXT) RETURNS UUID AS $$
DECLARE v_id UUID; v_key TEXT := lower(trim(p_identifier));
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Connexion requise.'; END IF;
  SELECT id INTO v_id FROM public.profiles
   WHERE lower(email) = v_key OR regexp_replace(phone, '[^0-9]', '', 'g') = regexp_replace(v_key, '[^0-9]', '', 'g') AND length(regexp_replace(v_key, '[^0-9]', '', 'g')) >= 8
   LIMIT 1;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Aucun compte Daheemo ne correspond à cet e-mail ou ce numéro. La personne doit d''abord créer un compte.'; END IF;
  IF v_id = auth.uid() THEN RAISE EXCEPTION 'Vous ne pouvez pas vous déléguer à vous-même.'; END IF;
  INSERT INTO public.delegates (owner_id, delegate_id) VALUES (auth.uid(), v_id)
  ON CONFLICT (owner_id, delegate_id) DO UPDATE SET revoked_at = NULL, created_at = now();
  RETURN v_id;
END; $$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.revoke_delegate(p_delegation UUID) RETURNS VOID AS $$
BEGIN
  UPDATE public.delegates SET revoked_at = now() WHERE id = p_delegation AND owner_id = auth.uid();
END; $$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.my_delegates() RETURNS TABLE (id UUID, delegate_id UUID, full_name TEXT, email TEXT, phone TEXT, created_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ) AS $$
  SELECT d.id, d.delegate_id, p.full_name, p.email, p.phone, d.created_at, d.revoked_at
    FROM public.delegates d JOIN public.profiles p ON p.id = d.delegate_id
   WHERE d.owner_id = auth.uid() ORDER BY d.created_at DESC;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.my_delegations() RETURNS TABLE (id UUID, owner_id UUID, full_name TEXT, email TEXT, created_at TIMESTAMPTZ) AS $$
  SELECT d.id, d.owner_id, p.full_name, p.email, d.created_at
    FROM public.delegates d JOIN public.profiles p ON p.id = d.owner_id
   WHERE d.delegate_id = auth.uid() AND d.revoked_at IS NULL ORDER BY d.created_at DESC;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.add_delegate(TEXT), public.revoke_delegate(UUID), public.my_delegates(), public.my_delegations() TO authenticated;

-- Lecture seule pour les délégués sur les données du propriétaire
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['properties','rental_lots','tenants','contracts','payments','expenses','interventions','property_inspections','documents','tenant_communications','receipts','lease_signatures']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=t AND column_name='user_id') THEN
      EXECUTE format('DROP POLICY IF EXISTS "Délégué lit" ON public.%I', t);
      EXECUTE format('CREATE POLICY "Délégué lit" ON public.%I FOR SELECT USING (public.is_delegate_of(user_id))', t);
    END IF;
  END LOOP;
END $$;
DROP POLICY IF EXISTS "Délégué lit le journal" ON public.activity_log;
CREATE POLICY "Délégué lit le journal" ON public.activity_log FOR SELECT USING (public.is_delegate_of(owner_id));
DROP POLICY IF EXISTS "Dossiers : lecture par un délégué" ON storage.objects;
CREATE POLICY "Dossiers : lecture par un délégué" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'dossiers' AND public.is_delegate_of_text((storage.foldername(name))[1]));
