-- 0027 — Index pour le tableau de bord de suivi du super admin (lecture rapide du journal global)
CREATE INDEX IF NOT EXISTS idx_activity_log_created ON public.activity_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_log_actor ON public.activity_log (actor_id, created_at DESC);
