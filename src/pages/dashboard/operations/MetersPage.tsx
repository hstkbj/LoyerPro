import React, { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { meterService, meterReadingService } from '../../../services/collection';
import type { Meter, MeterReading } from '../../../types';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { PageHeader, Panel, fieldClass, labelClass, useMyProperties, dateFr } from './shared';
import { dialog } from '../../../lib/dialog';

const KINDS = { water: 'Eau (SONEB)', electricity: 'Électricité (SBEE)' } as const;

export function MetersPage() {
  const { properties, nameOf } = useMyProperties();
  const [meters, setMeters] = useState<Meter[]>([]);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [propertyId, setPropertyId] = useState('');
  const [kind, setKind] = useState<Meter['kind']>('water');
  const [meterNumber, setMeterNumber] = useState('');
  const [draft, setDraft] = useState<Record<string, string>>({});

  const load = async () => {
    try {
      const [m, r] = await Promise.all([meterService.list(), meterReadingService.list()]);
      setMeters(m);
      setReadings(r);
    } catch (e: any) {
      setError(e.message);
    }
  };
  useEffect(() => { load(); }, []);

  const addMeter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyId) return setError('Choisissez un bien.');
    try {
      await meterService.create({ property_id: propertyId, kind, provider: kind === 'water' ? 'SONEB' : 'SBEE', meter_number: meterNumber.trim() || undefined });
      setAdding(false); setMeterNumber(''); setError('');
      load();
    } catch (err: any) {
      setError(err.message || "Enregistrement impossible. La migration 0007 est-elle appliquée ?");
    }
  };

  const addReading = async (m: Meter) => {
    const value = Number(draft[m.id]);
    if (!isFinite(value) || value < 0 || draft[m.id] === '' || draft[m.id] === undefined) return setError('Saisissez un index valide.');
    const last = readings.filter((r) => r.meter_id === m.id)[0];
    if (last && value < last.value && !(await dialog.confirm(`L'index saisi (${value}) est inférieur au précédent (${last.value}). Enregistrer quand même ?`, { title: 'Index inférieur au précédent' }))) return;
    try {
      await meterReadingService.create({ meter_id: m.id, reading_date: new Date().toISOString().slice(0, 10), value });
      setDraft({ ...draft, [m.id]: '' }); setError('');
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Compteurs" description="Relevés d'eau et d'électricité par bien, pour suivre les consommations et justifier les charges." action={!adding && <Button onClick={() => setAdding(true)}>Ajouter un compteur</Button>} />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {adding && (
        <form onSubmit={addMeter}>
          <Panel title="Nouveau compteur">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="m-prop" className={labelClass}>Bien</label>
                <select id="m-prop" value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className={fieldClass} required>
                  <option value="">Choisir…</option>
                  {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="m-kind" className={labelClass}>Type</label>
                <select id="m-kind" value={kind} onChange={(e) => setKind(e.target.value as Meter['kind'])} className={fieldClass}>
                  {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <Input label="N° de compteur" value={meterNumber} onChange={(e) => setMeterNumber(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setAdding(false)}>Annuler</Button>
              <Button type="submit">Enregistrer</Button>
            </div>
          </Panel>
        </form>
      )}
      {meters.length === 0 && !adding ? (
        <EmptyState icon={Gauge} title="Aucun compteur" description="Ajoutez les compteurs d'eau et d'électricité de vos biens, puis saisissez les index à chaque relevé." />
      ) : (
        <ul className="space-y-3">
          {meters.map((m) => {
            const rs = readings.filter((r) => r.meter_id === m.id).sort((a, b) => b.reading_date.localeCompare(a.reading_date));
            const conso = rs.length >= 2 ? rs[0].value - rs[1].value : null;
            return (
              <li key={m.id} className="rounded-md border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{KINDS[m.kind]}{m.meter_number ? ` · n° ${m.meter_number}` : ''}</p>
                    <p className="text-xs text-slate-500">{nameOf(m.property_id)}</p>
                  </div>
                  <div className="text-right text-xs text-slate-600">
                    {rs[0] ? <>Dernier index : <strong>{rs[0].value}</strong> ({dateFr(rs[0].reading_date)})</> : 'Aucun relevé'}
                    {conso !== null && <div>Consommation : <strong>{conso}</strong> {m.kind === 'water' ? 'm³' : 'kWh'}</div>}
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <input type="number" min="0" step="any" aria-label="Nouvel index" placeholder="Nouvel index" value={draft[m.id] ?? ''} onChange={(e) => setDraft({ ...draft, [m.id]: e.target.value })} className={fieldClass + ' max-w-48'} />
                  <Button size="sm" variant="outline" onClick={() => addReading(m)}>Enregistrer le relevé</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
