-- ==============================================================================
-- 0010 : un seul type de compte (propriétaire). L'agence = un propriétaire.
-- Idempotent. À exécuter dans Supabase > SQL Editor (ou via l'outil connecté).
-- ==============================================================================

-- 1. Les comptes « agence » existants deviennent des propriétaires (le nom commercial est conservé).
UPDATE public.profiles SET role = 'owner' WHERE role = 'agency';

-- 2. Toute nouvelle inscription est un propriétaire, quoi que contiennent les métadonnées.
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
    'owner',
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

-- 3. Documents de validation : plus de distinction agence / propriétaire.
--    Le RCCM, jusque-là réservé aux agences, devient un document facultatif.
UPDATE public.verification_document_types
   SET required = FALSE,
       description = 'Facultatif : si vous gérez pour une agence ou une société'
 WHERE applies_to = 'agency';
UPDATE public.verification_document_types SET applies_to = 'both' WHERE applies_to <> 'both';
