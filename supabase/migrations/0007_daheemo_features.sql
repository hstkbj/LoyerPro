-- ==============================================================================
-- Daheemo - Migration 0007 : nouvelles fonctionnalités
-- ------------------------------------------------------------------------------
-- Contenu :
--   1. properties : pièces, charges, durée de bail, type de location,
--      disponibilité, catégorie d'usage, vidéos, brouillon
--   2. profiles : code de parrainage + code du parrain
--   3. property_inspections (états des lieux)
--   4. interventions (demandes d'entretien)
--   5. meters / meter_readings (compteurs eau / électricité)
--   6. favorites (favoris des visiteurs connectés)
--   7. property_applications (candidatures sur une annonce)
--   8. management_requests ("Confier mon bien", écrites par le serveur)
--   9. referrals (suivi du parrainage)
--
-- Idempotente : peut être rejouée sans erreur.
-- À APPLIQUER seulement après validation (SQL Editor Supabase ou CLI).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PROPERTIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS rooms INTEGER CHECK (rooms IS NULL OR rooms >= 0),
  ADD COLUMN IF NOT EXISTS charges_amount NUMERIC DEFAULT 0 CHECK (charges_amount >= 0),
  ADD COLUMN IF NOT EXISTS lease_duration_months INTEGER CHECK (lease_duration_months IS NULL OR lease_duration_months > 0),
  ADD COLUMN IF NOT EXISTS rental_type TEXT NOT NULL DEFAULT 'long_term',
  ADD COLUMN IF NOT EXISTS available_from DATE,
  ADD COLUMN IF NOT EXISTS usage_category TEXT NOT NULL DEFAULT 'residential',
  ADD COLUMN IF NOT EXISTS videos TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT FALSE;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_rental_type_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_rental_type_check
      CHECK (rental_type IN ('long_term', 'seasonal'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_usage_category_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_usage_category_check
      CHECK (usage_category IN ('residential', 'professional', 'commercial', 'special'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_properties_usage_category ON public.properties (usage_category);
CREATE INDEX IF NOT EXISTS idx_properties_price ON public.properties (price);

-- ------------------------------------------------------------------------------
-- 2. PROFILES : parrainage
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS referral_code TEXT,
  ADD COLUMN IF NOT EXISTS referred_by_code TEXT;

UPDATE public.profiles
   SET referral_code = upper(substr(md5(id::text || 'daheemo'), 1, 8))
 WHERE referral_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_referral_code ON public.profiles (referral_code);

-- Le trigger d'inscription génère le code et mémorise le code du parrain
-- (champ "referred_by" des métadonnées, 20 caractères maximum).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_ref TEXT := upper(left(regexp_replace(COALESCE(NEW.raw_user_meta_data->>'referred_by', ''), '[^A-Za-z0-9]', '', 'g'), 20));
BEGIN
  INSERT INTO public.profiles (
    id, email, full_name, phone, role, agency_name,
    country, city, verification_status, verification_documents,
    referral_code, referred_by_code
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    COALESCE(NEW.raw_user_meta_data->>'role', 'owner'),
    NEW.raw_user_meta_data->>'agency_name',
    COALESCE(NEW.raw_user_meta_data->>'country', 'Bénin'),
    COALESCE(NEW.raw_user_meta_data->>'city', 'Cotonou'),
    COALESCE(NEW.raw_user_meta_data->>'verification_status', 'unverified'),
    COALESCE(NEW.raw_user_meta_data->'verification_documents', '[]'::jsonb),
    upper(substr(md5(NEW.id::text || 'daheemo'), 1, 8)),
    NULLIF(v_ref, '')
  )
  ON CONFLICT (id) DO UPDATE SET
    country = EXCLUDED.country,
    verification_status = EXCLUDED.verification_status,
    verification_documents = EXCLUDED.verification_documents;

  -- Suivi du parrainage : seulement si le code correspond à un autre compte.
  IF NULLIF(v_ref, '') IS NOT NULL THEN
    INSERT INTO public.referrals (referrer_id, referred_user_id, code, source)
    SELECT p.id, NEW.id, v_ref, 'signup'
      FROM public.profiles p
     WHERE p.referral_code = v_ref AND p.id <> NEW.id
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO public.subscriptions (user_id, plan_id, status, amount, payment_gateway)
  SELECT NEW.id, 'free', 'active', 0, 'system'
  WHERE NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id = NEW.id);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------------------------
-- 9. REFERRALS (créée avant le trigger ci-dessus en pratique ; ordre sans effet
--    car la fonction ne résout la table qu'à l'exécution)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referred_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  referred_request_id UUID,
  code TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'signup' CHECK (source IN ('signup', 'management_request')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'converted', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_referrals_user ON public.referrals (referred_user_id) WHERE referred_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON public.referrals (referrer_id);

ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Parrain et superadmin lisent les parrainages" ON public.referrals;
CREATE POLICY "Parrain et superadmin lisent les parrainages"
  ON public.referrals FOR SELECT
  USING (auth.uid() = referrer_id OR public.is_superadmin());
DROP POLICY IF EXISTS "Superadmin gère les parrainages" ON public.referrals;
CREATE POLICY "Superadmin gère les parrainages"
  ON public.referrals FOR UPDATE
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());
-- Pas de policy INSERT : les lignes sont créées par le trigger / le serveur.

-- ------------------------------------------------------------------------------
-- 3. ÉTATS DES LIEUX
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.property_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('entry', 'exit')),
  inspected_on DATE NOT NULL DEFAULT CURRENT_DATE,
  overall_condition TEXT NOT NULL DEFAULT 'good' CHECK (overall_condition IN ('excellent', 'good', 'fair', 'poor')),
  rooms JSONB NOT NULL DEFAULT '[]'::jsonb,
  photos TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
CREATE INDEX IF NOT EXISTS idx_inspections_user ON public.property_inspections (user_id);
CREATE INDEX IF NOT EXISTS idx_inspections_property ON public.property_inspections (property_id);

-- ------------------------------------------------------------------------------
-- 4. INTERVENTIONS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.interventions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('plumbing', 'electricity', 'cleaning', 'painting', 'security', 'other')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'done', 'cancelled')),
  cost NUMERIC CHECK (cost IS NULL OR cost >= 0),
  reported_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW()),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_interventions_user ON public.interventions (user_id);
CREATE INDEX IF NOT EXISTS idx_interventions_property ON public.interventions (property_id);

-- ------------------------------------------------------------------------------
-- 5. COMPTEURS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.meters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('water', 'electricity')),
  provider TEXT,
  meter_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
CREATE INDEX IF NOT EXISTS idx_meters_user ON public.meters (user_id);

CREATE TABLE IF NOT EXISTS public.meter_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  meter_id UUID NOT NULL REFERENCES public.meters(id) ON DELETE CASCADE,
  reading_date DATE NOT NULL DEFAULT CURRENT_DATE,
  value NUMERIC NOT NULL CHECK (value >= 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
CREATE INDEX IF NOT EXISTS idx_meter_readings_meter ON public.meter_readings (meter_id, reading_date DESC);

-- ------------------------------------------------------------------------------
-- 6. FAVORIS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.favorites (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW()),
  PRIMARY KEY (user_id, property_id)
);

-- ------------------------------------------------------------------------------
-- 7. CANDIDATURES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.property_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  applicant_name TEXT NOT NULL CHECK (char_length(applicant_name) BETWEEN 2 AND 120),
  applicant_phone TEXT NOT NULL CHECK (char_length(applicant_phone) BETWEEN 6 AND 30),
  applicant_email TEXT CHECK (applicant_email IS NULL OR char_length(applicant_email) <= 200),
  occupation TEXT CHECK (occupation IS NULL OR char_length(occupation) <= 120),
  monthly_income NUMERIC CHECK (monthly_income IS NULL OR monthly_income >= 0),
  household_size INTEGER CHECK (household_size IS NULL OR household_size BETWEEN 1 AND 50),
  desired_move_in DATE,
  message TEXT CHECK (message IS NULL OR char_length(message) <= 2000),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'shortlisted', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
CREATE INDEX IF NOT EXISTS idx_applications_owner ON public.property_applications (owner_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 8. DEMANDES "CONFIER MON BIEN"
-- Écrites uniquement par le serveur (service_role) après anti-spam.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.management_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  city TEXT,
  property_types TEXT[] NOT NULL DEFAULT '{}',
  usages TEXT[] NOT NULL DEFAULT '{}',
  occupancy TEXT CHECK (occupancy IS NULL OR occupancy IN ('vacant', 'occupied', 'soon_vacant')),
  motivations TEXT[] NOT NULL DEFAULT '{}',
  message TEXT,
  referral_code TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'signed', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
CREATE INDEX IF NOT EXISTS idx_management_requests_created ON public.management_requests (created_at DESC);

-- ==============================================================================
-- ROW LEVEL SECURITY
-- ==============================================================================
ALTER TABLE public.property_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interventions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meter_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.management_requests ENABLE ROW LEVEL SECURITY;

-- Données privées du propriétaire : lui seul (et le superadmin).
-- Les WITH CHECK vérifient aussi que le bien lui appartient.
DROP POLICY IF EXISTS "Propriétaire gère ses états des lieux" ON public.property_inspections;
CREATE POLICY "Propriétaire gère ses états des lieux" ON public.property_inspections FOR ALL
  USING (auth.uid() = user_id OR public.is_superadmin())
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND p.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Propriétaire gère ses interventions" ON public.interventions;
CREATE POLICY "Propriétaire gère ses interventions" ON public.interventions FOR ALL
  USING (auth.uid() = user_id OR public.is_superadmin())
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND p.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Propriétaire gère ses compteurs" ON public.meters;
CREATE POLICY "Propriétaire gère ses compteurs" ON public.meters FOR ALL
  USING (auth.uid() = user_id OR public.is_superadmin())
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND p.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Propriétaire gère ses relevés" ON public.meter_readings;
CREATE POLICY "Propriétaire gère ses relevés" ON public.meter_readings FOR ALL
  USING (auth.uid() = user_id OR public.is_superadmin())
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.meters m WHERE m.id = meter_id AND m.user_id = auth.uid())
  );

-- Favoris : chacun les siens.
DROP POLICY IF EXISTS "Chacun gère ses favoris" ON public.favorites;
CREATE POLICY "Chacun gère ses favoris" ON public.favorites FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Candidatures : un visiteur (même anonyme) peut postuler à une annonce
-- publiée ; seul le propriétaire du bien les lit et les traite.
DROP POLICY IF EXISTS "Postuler à une annonce publiée" ON public.property_applications;
CREATE POLICY "Postuler à une annonce publiée" ON public.property_applications FOR INSERT
  WITH CHECK (
    status = 'new'
    AND EXISTS (
      SELECT 1 FROM public.properties p
       WHERE p.id = property_id AND p.published = TRUE AND p.user_id = owner_id
    )
  );
DROP POLICY IF EXISTS "Propriétaire lit ses candidatures" ON public.property_applications;
CREATE POLICY "Propriétaire lit ses candidatures" ON public.property_applications FOR SELECT
  USING (auth.uid() = owner_id OR public.is_superadmin());
DROP POLICY IF EXISTS "Propriétaire traite ses candidatures" ON public.property_applications;
CREATE POLICY "Propriétaire traite ses candidatures" ON public.property_applications FOR UPDATE
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "Propriétaire supprime ses candidatures" ON public.property_applications;
CREATE POLICY "Propriétaire supprime ses candidatures" ON public.property_applications FOR DELETE
  USING (auth.uid() = owner_id);

-- Demandes de gestion : lecture par leur auteur et le superadmin ;
-- aucune écriture directe (le serveur utilise service_role).
DROP POLICY IF EXISTS "Lecture des demandes de gestion" ON public.management_requests;
CREATE POLICY "Lecture des demandes de gestion" ON public.management_requests FOR SELECT
  USING (auth.uid() = user_id OR public.is_superadmin());
DROP POLICY IF EXISTS "Superadmin traite les demandes de gestion" ON public.management_requests;
CREATE POLICY "Superadmin traite les demandes de gestion" ON public.management_requests FOR UPDATE
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- ==============================================================================
-- FIN
-- ==============================================================================
