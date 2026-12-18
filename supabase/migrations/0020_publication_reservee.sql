-- ==============================================================================
-- 0020 : Seuls l'équipe Daheemo (superadmin, gestionnaire) et les agents publient
-- sur le site. Un propriétaire ne peut pas mettre un bien en ligne : il le confie
-- via Piloth ou Mandah. Idempotent.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.restrict_property_publication()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF COALESCE(NEW.published, FALSE) AND (TG_OP = 'INSERT' OR NOT COALESCE(OLD.published, FALSE)) THEN
    IF auth.role() = 'service_role' OR public.is_superadmin() OR public.is_gestionnaire() OR public.is_agent() THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Seuls Daheemo et les agents immobiliers publient des annonces. Confiez votre bien à Daheemo (Piloth ou Mandah).';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_restrict_property_publication ON public.properties;
CREATE TRIGGER trg_restrict_property_publication
  BEFORE INSERT OR UPDATE OF published ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.restrict_property_publication();
