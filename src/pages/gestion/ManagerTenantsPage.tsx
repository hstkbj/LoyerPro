import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, Mail, Users } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { PageHeader, Panel, fieldClass } from '../dashboard/operations/shared';

interface Row {
  id: string; full_name: string; phone: string; email?: string | null; user_id: string;
  contracts?: { id: string; status: string; property_id: string; property?: { id: string; title: string } | null }[];
}

/** Locataires des biens confiés au gestionnaire (les droits d'accès sont appliqués par la base). */
export function ManagerTenantsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) { setLoading(false); return; }
    supabase.from('tenants')
      .select('id, full_name, phone, email, user_id, contracts(id, status, property_id, property:properties(id, title))')
      .order('full_name')
      .then(({ data, error: e }) => {
        if (e) setError(e.message);
        setRows((data || []) as unknown as Row[]);
        setLoading(false);
      });
  }, []);

  const list = rows.filter((r) => `${r.full_name} ${r.phone} ${r.email || ''}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Locataires" description="Les locataires de vos biens confiés. Pour en ajouter un, ouvrez le bien et créez un bail." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      <input aria-label="Rechercher un locataire" placeholder="Rechercher par nom, téléphone, e-mail…" value={q} onChange={(e) => setQ(e.target.value)} className={fieldClass} />
      <Panel title={`${list.length} locataire${list.length > 1 ? 's' : ''}`}>
        {loading ? <p className="text-sm text-slate-500">Chargement…</p> : list.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-slate-600"><Users className="h-4 w-4 text-slate-400" /> Aucun locataire pour le moment.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((t) => {
              const active = (t.contracts || []).filter((c) => c.status === 'active');
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{t.full_name}</p>
                    <p className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                      <a href={`tel:${t.phone}`} className="inline-flex items-center gap-1 hover:text-brand-700"><Phone className="h-3 w-3" />{t.phone}</a>
                      {t.email && <a href={`mailto:${t.email}`} className="inline-flex items-center gap-1 hover:text-brand-700"><Mail className="h-3 w-3" />{t.email}</a>}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {active.length === 0 ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">Sans bail actif</span> : active.map((c) => (
                      c.property ? <Link key={c.id} to={`/gestion/${c.property.id}`} className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700 hover:underline">{c.property.title}</Link> : null
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
