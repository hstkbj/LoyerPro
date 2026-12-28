-- 0023 : « Accessibilité » : séparation des voies (goudron / pavés / grande voie).
-- L'ancienne valeur 'roadside' reste acceptée pour les annonces existantes.
ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_accessibility_check;
ALTER TABLE public.properties ADD CONSTRAINT properties_accessibility_check
  CHECK (accessibility IS NULL OR accessibility IN
    ('tarred_road', 'paved_road', 'main_road', 'roadside', 'very_accessible', 'accessible'));
