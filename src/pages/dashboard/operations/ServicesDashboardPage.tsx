import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Check } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { Button } from '../../../components/ui/Button';
import { PageHeader, Panel } from './shared';
import { getSupabase } from '../../../services/supabase/client';

export function ServicesDashboardPage() {
  const { profile } = useAuth();
  const code = profile?.referral_code;
  const [count, setCount] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const link = code ? `${window.location.origin}/register?ref=${code}` : '';

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !code) return;
    supabase.from('referrals').select('id', { count: 'exact', head: true }).then(({ count: c, error }) => {
      if (!error) setCount(c ?? 0);
    });
  }, [code]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* presse-papiers indisponible */
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Services" description="Déléguez la gestion de vos biens à Daheemo et parrainez d'autres propriétaires." />
      <Panel title="Daheemo Gestion">
        <p className="text-sm text-slate-700">
          Location rapide, recouvrement, administratif, protection juridique, entretien et accompagnement, pour 5,9 % HT des loyers encaissés.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/confier-mon-bien"><Button>Confier mon bien</Button></Link>
          <Link to="/services"><Button variant="outline">Voir l'offre et simuler</Button></Link>
        </div>
      </Panel>
      <Panel title="Parrainage">
        {code ? (
          <>
            <p className="text-sm text-slate-700">Partagez votre code : vos filleuls le saisissent à l'inscription ou dans « Confier mon bien ».</p>
            <div className="flex flex-wrap items-center gap-3">
              <code className="rounded bg-slate-100 px-3 py-2 text-sm font-bold tracking-widest text-ink">{code}</code>
              <Button variant="outline" size="sm" onClick={copy}>
                {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
                {copied ? 'Lien copié' : "Copier le lien d'inscription"}
              </Button>
            </div>
            {count !== null && <p className="text-xs text-slate-500">Parrainages enregistrés : <strong>{count}</strong></p>}
          </>
        ) : (
          <p className="text-sm text-slate-500">Votre code de parrainage sera disponible une fois la mise à jour de la base appliquée.</p>
        )}
      </Panel>
    </div>
  );
}
