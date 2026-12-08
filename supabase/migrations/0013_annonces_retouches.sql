-- ==============================================================================
-- 0013 : retouches des annonces
--   * chambres / salons / pièces séparés (living_rooms)
--   * usage spécial précisé (église, etc.)
--   * conditions d'entrée détaillées : caution, avance, commission, caution eau & électricité
--   * deposit_months n'a plus de valeur par défaut (il affichait « Caution : 1 mois » partout)
-- Idempotent.
-- ==============================================================================
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS living_rooms INTEGER,
  ADD COLUMN IF NOT EXISTS special_usage TEXT,
  ADD COLUMN IF NOT EXISTS advance_months NUMERIC,
  ADD COLUMN IF NOT EXISTS commission_months NUMERIC,
  ADD COLUMN IF NOT EXISTS utilities_deposit NUMERIC;

ALTER TABLE public.properties ALTER COLUMN deposit_months DROP DEFAULT;
-- La valeur 1 venait du défaut de la colonne, jamais d'une saisie : on la retire des annonces existantes.
UPDATE public.properties SET deposit_months = NULL WHERE deposit_months = 1;

CREATE INDEX IF NOT EXISTS idx_properties_condition ON public.properties(property_condition);
