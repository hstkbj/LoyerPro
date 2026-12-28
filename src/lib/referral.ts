import { useEffect, useState } from 'react';
import { getSupabase } from '../services/supabase/client';

export interface ReferralRates { level1: number; level2: number }
export const DEFAULT_REFERRAL_RATES: ReferralRates = { level1: 40, level2: 20 };

/** Taux de parrainage réglés par le gestionnaire (40 % / 20 % par défaut). */
export function useReferralRates(): ReferralRates {
  const [rates, setRates] = useState<ReferralRates>(DEFAULT_REFERRAL_RATES);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.from('platform_settings').select('value').eq('key', 'referral').maybeSingle().then(({ data }) => {
      const v = (data as any)?.value;
      if (v) setRates({ level1: Number(v.level1_percent ?? 40), level2: Number(v.level2_percent ?? 20) });
    });
  }, []);
  return rates;
}

export const referralLink = (code?: string | null) => (code ? `${window.location.origin}/register?ref=${code}` : '');
export const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
