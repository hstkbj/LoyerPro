import React from 'react';

const ENTITY: Record<string, string> = {
  properties: 'Bien', tenants: 'Locataire', payments: 'Paiement', contracts: 'Contrat', interventions: 'Intervention',
  expenses: 'Dépense', documents: 'Document', tenant_communications: 'Communication', property_inspections: 'État des lieux', receipts: 'Quittance',
};
const FIELD: Record<string, string> = {
  title: 'Titre', price: 'Loyer', status: 'Statut', published: 'Publié', city: 'Ville', neighborhood: 'Quartier', address: 'Adresse',
  amount: 'Montant', rent_amount: 'Loyer', full_name: 'Nom', phone: 'Téléphone', email: 'E-mail', exit_date: 'Date de sortie',
  exit_notice_date: 'Préavis', deposit_amount: 'Caution', end_date: 'Fin du contrat', payment_day: 'Jour de paiement', description: 'Description',
  profession: 'Profession', cost: 'Coût', archived_at: 'Archivage',
};
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
};

/** Chronologie horodatée par le serveur : date, heure, auteur, nature, ancienne et nouvelle valeur, référence. */
export function Timeline({ events }: { events: any[] }) {
  if (!events.length) return <p className="text-sm text-slate-500">Aucun événement enregistré pour le moment. Dès qu'une information est ajoutée ou modifiée, elle apparaît ici avec sa date, son heure et son auteur.</p>;
  return (
    <ol className="relative space-y-4 border-l-2 border-brand-100 pl-5">
      {events.map((e) => {
        const keys = Object.keys(e.new_values || e.old_values || {}).filter((k) => !['id', 'user_id', 'created_at', 'owner_id'].includes(k));
        return (
          <li key={e.id} className="relative">
            <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-brand-600" />
            <p className="text-sm font-semibold text-ink">{e.summary} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{ENTITY[e.entity_type] || e.entity_type}</span></p>
            <p className="text-xs text-slate-500">{stamp(e.created_at)} · par {e.actor_name || 'Système'} · réf. {e.reference}</p>
            {e.action === 'updated' && keys.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                {keys.slice(0, 6).map((k) => (
                  <li key={k}><span className="font-medium">{FIELD[k] || k}</span> : <span className="text-slate-400 line-through">{show(e.old_values?.[k])}</span> → <span className="font-semibold text-ink">{show(e.new_values?.[k])}</span></li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
