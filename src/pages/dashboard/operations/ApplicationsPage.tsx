import React, { useEffect, useState } from 'react';
import { UserCheck, Phone, Mail } from 'lucide-react';
import { applicationService } from '../../../services/collection';
import type { PropertyApplication } from '../../../types';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import { PageHeader, useMyProperties, dateFr } from './shared';
import { useGeo } from '../../../contexts/GeoContext';

const STATUSES: Record<PropertyApplication['status'], string> = { new: 'Nouvelle', shortlisted: 'Retenue', accepted: 'Acceptée', rejected: 'Refusée' };

export function ApplicationsPage() {
  const { nameOf } = useMyProperties();
  const { formatPrice } = useGeo();
  const [items, setItems] = useState<PropertyApplication[]>([]);
  const [error, setError] = useState('');
  const load = () => applicationService.list().then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const setStatus = async (id: string, status: PropertyApplication['status']) => {
    await applicationService.update(id, { status });
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Candidatures" description="Dossiers de personnes intéressées par vos annonces publiées." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {items.length === 0 ? (
        <EmptyState icon={UserCheck} title="Aucune candidature" description="Quand un visiteur postule à l'une de vos annonces, son dossier apparaît ici." />
      ) : (
        <ul className="space-y-3">
          {items.map((a) => (
            <li key={a.id} className="rounded-md border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{a.applicant_name}</p>
                  <p className="text-xs text-slate-500">Pour : {nameOf(a.property_id)} · {dateFr(a.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={a.status === 'accepted' ? 'success' : a.status === 'rejected' ? 'danger' : 'info'}>{STATUSES[a.status]}</Badge>
                  <select aria-label="Statut" value={a.status} onChange={(e) => setStatus(a.id, e.target.value as PropertyApplication['status'])} className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs">
                    {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                <a href={`tel:${a.applicant_phone}`} className="inline-flex items-center gap-1 hover:text-brand-700"><Phone className="h-3 w-3" />{a.applicant_phone}</a>
                {a.applicant_email && <a href={`mailto:${a.applicant_email}`} className="inline-flex items-center gap-1 hover:text-brand-700"><Mail className="h-3 w-3" />{a.applicant_email}</a>}
                {a.occupation && <span>{a.occupation}</span>}
                {a.monthly_income ? <span>Revenu : {formatPrice(a.monthly_income)}/mois</span> : null}
                {a.household_size ? <span>{a.household_size} personne(s)</span> : null}
                {a.desired_move_in && <span>Entrée souhaitée : {dateFr(a.desired_move_in)}</span>}
              </p>
              {a.message && <p className="mt-2 text-xs text-slate-500">{a.message}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
