import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CreditCard, Download, Lock, MessageCircle, Printer } from 'lucide-react';
import { Logo } from '../../components/ui/Logo';
import { Button } from '../../components/ui/Button';
import { fcfa, kindLabel, methodLabel, monthLabel } from '../../lib/rentMonths';
import { printReceipts, downloadReceiptsPdf, whatsappReceipt, type ReceiptData } from '../../lib/receiptPrint';

interface Space {
  tenant: { full_name: string; pay_online: boolean };
  owner: { name: string; phone: string };
  property: { title?: string; address?: string } | null;
  rent_amount: number | null; unit_label?: string | null;
  due: { period: string; label: string; amount: number }[];
  receipts: { id: string; number: string; kind: string; label?: string; period_month: string; amount: number; paid_at: string; method?: string }[];
}

/** Espace du locataire, sans compte : lien secret → ses quittances + paiement du loyer en ligne. */
export function TenantSpacePage({ tokenProp, embedded }: { tokenProp?: string; embedded?: boolean } = {}) {
  const routeParams = useParams();
  const token = tokenProp ?? routeParams.token ?? '';
  const [params] = useSearchParams();
  const [data, setData] = useState<Space | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [paying, setPaying] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/tenant-space/${encodeURIComponent(token)}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Lien invalide.');
      setData(j as Space);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => {
    const tx = params.get('id');
    const status = params.get('status');
    (async () => {
      if (tx) {
        try {
          const r = await fetch(`/api/pay/${encodeURIComponent(token)}/verify?tx=${encodeURIComponent(tx)}`);
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.status === 'approved') setMsg('Paiement reçu. Votre quittance est disponible ci-dessous.');
          else if (status === 'declined' || status === 'canceled') setMsg("Le paiement n'a pas abouti. Vous pouvez réessayer.");
          else if (r.ok) setMsg('Paiement en cours de confirmation. Actualisez dans un instant.');
        } catch { /* la page se charge quand même */ }
      }
      await load();
    })();
  }, [token, params, load]);

  const toggle = (p: string) => setPicked((c) => (c.includes(p) ? c.filter((x) => x !== p) : [...c, p]));
  const total = (data?.due || []).filter((d) => picked.includes(d.period)).reduce((a, d) => a + d.amount, 0);

  const pay = async () => {
    setPaying(true); setError('');
    try {
      const r = await fetch(`/api/pay/${encodeURIComponent(token)}/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ periods: picked }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Paiement indisponible.');
      if (j.simulated) { setMsg(j.notice || 'Paiement en ligne non activé.'); return; }
      window.location.href = j.url;
    } catch (e: any) { setError(e.message); }
    finally { setPaying(false); }
  };

  const toData = (r: Space['receipts'][number]): ReceiptData => ({
    number: r.number, kind: r.kind, label: r.label, period_month: r.period_month, amount: Number(r.amount), paid_at: r.paid_at, method: r.method,
    owner_name: data?.owner.name, tenant_name: data?.tenant.full_name, property_title: data?.unit_label || data?.property?.title, property_address: data?.property?.address,
  });

  return (
    <div className={embedded ? '' : 'min-h-screen bg-slate-50 px-4 py-8'}>
      <div className={embedded ? 'space-y-5' : 'mx-auto max-w-xl space-y-5'}>
        {!embedded && <div className="flex justify-center"><Logo /></div>}
        {loading ? <div className="h-48 animate-pulse rounded-xl bg-slate-200" /> : !data ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <Lock className="mx-auto h-10 w-10 text-slate-400" />
            <h1 className="mt-3 text-lg font-bold text-slate-900">Lien invalide</h1>
            <p className="mt-1 text-sm text-slate-500">{error || 'Demandez le lien à votre bailleur.'}</p>
          </div>
        ) : (
          <>
            {!embedded && <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h1 className="text-lg font-bold text-slate-900">Bonjour {data.tenant.full_name.split(' ')[0]}</h1>
              <p className="text-xs text-slate-500">{data.property?.title}{data.property?.address ? ` · ${data.property.address}` : ''}</p>
              {data.owner.name && <p className="mt-1 text-xs text-slate-500">Bailleur : {data.owner.name}{data.owner.phone ? ` · ${data.owner.phone}` : ''}</p>}
              <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-400"><Lock className="h-3 w-3" />Page personnelle : ne partagez pas ce lien.</p>
            </div>}

            {msg && <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{msg}</div>}
            {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

            <div id="payer" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Loyer à payer</h2>
              {data.due.length === 0 ? <p className="text-sm text-emerald-700">Vous êtes à jour. Merci !</p> : !data.tenant.pay_online ? (
                <p className="text-sm text-slate-600">Le paiement en ligne n'est pas activé pour votre dossier. Demandez à votre bailleur de l'activer, ou réglez-le directement avec lui.</p>
              ) : (
                <>
                  <div className="space-y-2">
                    {data.due.map((d) => (
                      <label key={d.period} className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-sm ${picked.includes(d.period) ? 'border-brand-600 bg-brand-50' : 'border-slate-200'}`}>
                        <span className="flex items-center gap-2"><input type="checkbox" checked={picked.includes(d.period)} onChange={() => toggle(d.period)} /><span className="capitalize">{d.label}</span></span>
                        <b>{fcfa(d.amount)}</b>
                      </label>
                    ))}
                  </div>
                  <Button size="lg" className="w-full" disabled={!picked.length} isLoading={paying} onClick={pay}><CreditCard className="mr-2 h-5 w-5" />Payer {picked.length ? fcfa(total) : ''}</Button>
                  <p className="text-center text-[11px] text-slate-500">Paiement sécurisé par Mobile Money ou carte (FedaPay). Votre quittance est générée automatiquement.</p>
                </>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Mes quittances</h2>
              {data.receipts.length === 0 ? <p className="text-sm text-slate-500">Aucune quittance pour le moment.</p> : (
                <div className="divide-y divide-slate-100">
                  {data.receipts.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div>
                        <div className="font-semibold capitalize text-slate-900">{kindLabel(r.kind, r.label)} · {monthLabel(r.period_month)}</div>
                        <div className="text-[11px] text-slate-500">{r.number} · {new Date(r.paid_at).toLocaleDateString('fr-FR')} · {methodLabel(r.method)}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <b>{fcfa(Number(r.amount))}</b>
                        <button onClick={() => printReceipts([toData(r)])} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:border-brand-600 hover:text-brand-700" title="Imprimer"><Printer className="h-4 w-4" /></button>
                        <button onClick={() => downloadReceiptsPdf([toData(r)])} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:border-brand-600 hover:text-brand-700" title="Télécharger en PDF"><Download className="h-4 w-4" /></button>
                        <button onClick={() => whatsappReceipt(toData(r), null, token ? `${window.location.origin}/mes-quittances/${token}` : undefined)} className="rounded-md border border-emerald-300 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100" title="Partager sur WhatsApp"><MessageCircle className="h-4 w-4" /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
