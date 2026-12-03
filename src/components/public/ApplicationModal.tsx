import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Honeypot } from '../ui/Honeypot';
import { HONEYPOT_FIELD } from '../../lib/antiSpam';
import * as v from '../../lib/validation';
import type { Property } from '../../types';
import { CheckCircle2 } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  property: Property;
}

export function ApplicationModal({ isOpen, onClose, property }: Props) {
  const [f, setF] = useState({ name: '', phone: '', email: '', occupation: '', income: '', household: '', moveIn: '', message: '' });
  const [honeypot, setHoneypot] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = v.compact({ name: v.fullName(f.name), phone: v.phone(f.phone), email: f.email ? v.email(f.email) : '' });
    setErrors(found);
    if (!v.isValid(found)) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, propertyId: property.id, [HONEYPOT_FIELD]: honeypot }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.ok) setDone(true);
      else if (body?.fields) setErrors(body.fields);
      else setError(body?.error || "Votre candidature n'a pas pu être envoyée.");
    } catch {
      setError('Connexion impossible. Réessayez.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Déposer ma candidature">
      {done ? (
        <div className="py-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-brand-600" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-slate-900">Candidature envoyée</p>
          <p className="mt-1 text-xs text-slate-500">Le bailleur vous contactera s'il retient votre dossier.</p>
          <Button className="mt-4" onClick={onClose}>Fermer</Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-3">
          <Honeypot value={honeypot} onChange={setHoneypot} />
          <p className="text-xs text-slate-500">Pour : {property.title}</p>
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700">{error}</div>}
          <Input label="Nom complet" required error={errors.name} value={f.name} onChange={set('name')} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Téléphone" required type="tel" error={errors.phone} value={f.phone} onChange={set('phone')} />
            <Input label="E-mail" type="email" error={errors.email} value={f.email} onChange={set('email')} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Profession" value={f.occupation} onChange={set('occupation')} />
            <Input label="Revenu mensuel" type="number" min="0" value={f.income} onChange={set('income')} />
            <Input label="Personnes dans le foyer" type="number" min="1" value={f.household} onChange={set('household')} />
            <Input label="Entrée souhaitée" type="date" value={f.moveIn} onChange={set('moveIn')} />
          </div>
          <textarea aria-label="Message" rows={3} maxLength={2000} placeholder="Un mot pour le bailleur" value={f.message} onChange={set('message')} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm focus:border-brand-600 focus:outline-none" />
          <Button type="submit" isLoading={loading} className="w-full">Envoyer ma candidature</Button>
        </form>
      )}
    </Modal>
  );
}
