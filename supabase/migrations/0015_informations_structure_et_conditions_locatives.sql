-- Informations structurées des annonces, équipements, accessibilité et frais de visite.
-- Les valeurs restent nulles pour les anciennes annonces jusqu'à leur mise à jour.
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS household_count INTEGER,
  ADD COLUMN IF NOT EXISTS floor_number INTEGER,
  ADD COLUMN IF NOT EXISTS households_per_floor INTEGER,
  ADD COLUMN IF NOT EXISTS water_meter_type TEXT,
  ADD COLUMN IF NOT EXISTS electricity_meter_type TEXT,
  ADD COLUMN IF NOT EXISTS air_conditioning_status TEXT,
  ADD COLUMN IF NOT EXISTS fan_status TEXT,
  ADD COLUMN IF NOT EXISTS garage_capacity INTEGER,
  ADD COLUMN IF NOT EXISTS vehicle_access BOOLEAN,
  ADD COLUMN IF NOT EXISTS secure_motorcycle_access BOOLEAN,
  ADD COLUMN IF NOT EXISTS accessibility TEXT,
  ADD COLUMN IF NOT EXISTS visit_fee_amount INTEGER;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_household_count_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_household_count_check
      CHECK (household_count IS NULL OR household_count BETWEEN 2 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_floor_number_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_floor_number_check
      CHECK (floor_number IS NULL OR floor_number BETWEEN 0 AND 30);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_households_per_floor_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_households_per_floor_check
      CHECK (households_per_floor IS NULL OR households_per_floor BETWEEN 1 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_water_meter_type_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_water_meter_type_check
      CHECK (water_meter_type IS NULL OR water_meter_type IN ('personal_meter', 'submeter', 'not_available', 'not_applicable'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_electricity_meter_type_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_electricity_meter_type_check
      CHECK (electricity_meter_type IS NULL OR electricity_meter_type IN ('personal_meter', 'submeter', 'not_available', 'not_applicable'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_air_conditioning_status_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_air_conditioning_status_check
      CHECK (air_conditioning_status IS NULL OR air_conditioning_status IN ('available', 'planned', 'unavailable', 'not_applicable'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_fan_status_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_fan_status_check
      CHECK (fan_status IS NULL OR fan_status IN ('available', 'planned', 'unavailable', 'not_applicable'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_garage_capacity_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_garage_capacity_check
      CHECK (garage_capacity IS NULL OR garage_capacity BETWEEN 0 AND 30);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_accessibility_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_accessibility_check
      CHECK (accessibility IS NULL OR accessibility IN ('roadside', 'very_accessible', 'accessible'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_visit_fee_amount_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_visit_fee_amount_check
      CHECK (visit_fee_amount IS NULL OR visit_fee_amount IN (0, 2000, 3000, 5000, 10000));
  END IF;
END $$;
