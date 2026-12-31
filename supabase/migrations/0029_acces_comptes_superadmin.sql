-- 0029 — Journal des entrées du super admin dans les comptes (« Entrer / Quitter »)
CREATE TABLE IF NOT EXISTS public.admin_impersonations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL,
  target_id UUID NOT NULL,
  target_name TEXT,
  target_role TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_admin_impersonations_started ON public.admin_impersonations (started_at DESC);
ALTER TABLE public.admin_impersonations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Superadmin lit les accès" ON public.admin_impersonations;
CREATE POLICY "Superadmin lit les accès" ON public.admin_impersonations FOR SELECT USING (public.is_superadmin());
-- Aucune politique d'écriture : seul le serveur (clé de service) enregistre une entrée ou une sortie.
