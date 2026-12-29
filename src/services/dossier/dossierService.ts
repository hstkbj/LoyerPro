import { getSupabase } from '../supabase/client';
import { propertyService } from '../properties/propertyService';
import { tenantService } from '../tenants/tenantService';
import { isPaidStatus } from '../../lib/paymentStatus';
import type { Property, Tenant } from '../../types';

const db = () => {
  const s = getSupabase();
  if (!s) throw new Error('Base de données non configurée.');
  return s;
};

export const currentPeriod = () => new Date().toISOString().slice(0, 7);

export interface ContractLite {
  id: string; tenant_id: string; property_id: string; lot_id?: string | null; rent_amount: number;
  payment_day: number; start_date: string; end_date?: string | null; status: string; deposit_amount?: number | null;
}

export type TenantState = 'ok' | 'late' | 'notice' | 'left' | 'nocontract';
export interface TenantStatus { state: TenantState; label: string; days?: number; endSoon?: string | null }

export const SIX_MONTHS_DAYS = 183;

/** Statut automatique : À jour / En retard dès le lendemain de l'échéance / Échéance proche (6, 3, 1 mois). */
export function tenantStatus(tenant: Tenant & any, contract: ContractLite | undefined, paidThisMonth: number): TenantStatus {
  if (tenant.archived_at || (tenant.exit_date && new Date(tenant.exit_date) <= new Date())) return { state: 'left', label: 'Parti' };
  if (!contract) return { state: 'nocontract', label: 'Sans contrat' };
  let endSoon: string | null = null;
  if (contract.end_date) {
    const days = Math.ceil((new Date(contract.end_date).getTime() - Date.now()) / 86400000);
    if (days >= 0 && days <= 30) endSoon = 'Échéance dans moins de 1 mois';
    else if (days > 30 && days <= 92) endSoon = 'Échéance dans moins de 3 mois';
    else if (days > 92 && days <= SIX_MONTHS_DAYS) endSoon = 'Échéance dans moins de 6 mois';
  }
  if (tenant.exit_notice_date) return { state: 'notice', label: 'En préavis', endSoon };
  const day = new Date().getDate();
  if (paidThisMonth < Number(contract.rent_amount) && day > (contract.payment_day || 5)) {
    return { state: 'late', label: 'En retard', days: day - (contract.payment_day || 5), endSoon };
  }
  return { state: 'ok', label: 'À jour', endSoon };
}

export interface PortfolioData {
  properties: Property[];
  contracts: ContractLite[];
  paid: Record<string, number>;           // contract_id -> loyer payé ce mois
  lots: any[];
  openInterventions: Record<string, number>;
  tenants: (Tenant & any)[];
}

export const dossierService = {
  async loadPortfolio(includeManaged = false): Promise<PortfolioData> {
    const sb = db();
    const properties = await propertyService.getMyProperties(undefined, includeManaged);
    const ids = properties.map((p) => p.id);
    if (!ids.length) return { properties, contracts: [], paid: {}, lots: [], openInterventions: {}, tenants: [] };
    const [c, l, i] = await Promise.all([
      sb.from('contracts').select('id, tenant_id, property_id, lot_id, rent_amount, payment_day, start_date, end_date, status, deposit_amount').in('property_id', ids).eq('status', 'active'),
      sb.from('rental_lots').select('*').in('property_id', ids),
      sb.from('interventions').select('property_id, status').in('property_id', ids).in('status', ['open', 'in_progress']),
    ]);
    const contracts = ((c.data || []) as any[]).map((x) => ({ ...x, rent_amount: Number(x.rent_amount) })) as ContractLite[];
    const paid: Record<string, number> = {};
    if (contracts.length) {
      const { data: pays } = await sb.from('payments').select('contract_id, amount, status, kind').in('contract_id', contracts.map((x) => x.id)).eq('period_month', currentPeriod());
      for (const p of (pays || []) as any[]) {
        if ((p.kind && p.kind !== 'rent') || !isPaidStatus(p.status)) continue;
        paid[p.contract_id] = (paid[p.contract_id] || 0) + Number(p.amount);
      }
    }
    const openInterventions: Record<string, number> = {};
    for (const x of (i.data || []) as any[]) openInterventions[x.property_id] = (openInterventions[x.property_id] || 0) + 1;
    return { properties, contracts, paid, lots: (l.data || []) as any[], openInterventions, tenants: [] };
  },

  async loadTenantsOverview(): Promise<{ tenants: (Tenant & any)[]; contracts: ContractLite[]; paid: Record<string, number>; properties: Record<string, any>; lots: Record<string, any> }> {
    const sb = db();
    const tenants = (await tenantService.getMyTenants()) as any[];
    if (!tenants.length) return { tenants, contracts: [], paid: {}, properties: {}, lots: {} };
    const { data: cs } = await sb.from('contracts')
      .select('id, tenant_id, property_id, lot_id, rent_amount, payment_day, start_date, end_date, status, deposit_amount')
      .in('tenant_id', tenants.map((t) => t.id)).order('start_date', { ascending: false });
    const contracts = ((cs || []) as any[]).map((x) => ({ ...x, rent_amount: Number(x.rent_amount) })) as ContractLite[];
    const active = contracts.filter((c) => c.status === 'active');
    const paid: Record<string, number> = {};
    if (active.length) {
      const { data: pays } = await sb.from('payments').select('contract_id, amount, status, kind').in('contract_id', active.map((x) => x.id)).eq('period_month', currentPeriod());
      for (const p of (pays || []) as any[]) {
        if ((p.kind && p.kind !== 'rent') || !isPaidStatus(p.status)) continue;
        paid[p.contract_id] = (paid[p.contract_id] || 0) + Number(p.amount);
      }
    }
    const propIds = [...new Set(contracts.map((c) => c.property_id))];
    const lotIds = [...new Set(contracts.map((c) => c.lot_id).filter(Boolean))] as string[];
    const properties: Record<string, any> = {};
    const lots: Record<string, any> = {};
    if (propIds.length) {
      const { data } = await sb.from('properties').select('id, title, city, neighborhood, dh_code, type').in('id', propIds);
      for (const p of (data || []) as any[]) properties[p.id] = p;
    }
    if (lotIds.length) {
      const { data } = await sb.from('rental_lots').select('id, label, dh_code').in('id', lotIds);
      for (const l of (data || []) as any[]) lots[l.id] = l;
    }
    return { tenants, contracts, paid, properties, lots };
  },

  async activity(filter: { property_id?: string; tenant_id?: string }, limit = 300) {
    let q = db().from('activity_log').select('*').order('created_at', { ascending: false }).limit(limit);
    if (filter.property_id) q = q.eq('property_id', filter.property_id);
    if (filter.tenant_id) q = q.eq('tenant_id', filter.tenant_id);
    const { data, error } = await q;
    if (error) throw error;
    return (data || []) as any[];
  },

  async documents(filter: { property_id?: string; tenant_id?: string }) {
    let q = db().from('documents').select('*').order('created_at', { ascending: false });
    if (filter.property_id) q = q.eq('property_id', filter.property_id);
    if (filter.tenant_id) q = q.eq('tenant_id', filter.tenant_id);
    const { data, error } = await q;
    if (error) throw error;
    return (data || []) as any[];
  },

  async uploadDocument(file: File, meta: { property_id?: string | null; tenant_id?: string | null; category: string }) {
    const sb = db();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error('Connexion requise.');
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${user.id}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safe}`;
    const up = await sb.storage.from('dossiers').upload(path, file, { upsert: false, contentType: file.type || undefined });
    if (up.error) throw new Error(`Envoi impossible : ${up.error.message} (la migration 0025 est-elle appliquée ?)`);
    const { error } = await sb.from('documents').insert({
      user_id: user.id, property_id: meta.property_id || null, tenant_id: meta.tenant_id || null,
      category: meta.category, name: file.name, file_path: path, mime_type: file.type || null, size_bytes: file.size,
    });
    if (error) throw error;
  },

  async signedUrl(path: string) {
    const { data, error } = await db().storage.from('dossiers').createSignedUrl(path, 120);
    if (error || !data) throw new Error(error?.message || 'Lien indisponible.');
    return data.signedUrl;
  },

  async communications(tenantId: string) {
    const { data, error } = await db().from('tenant_communications').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as any[];
  },

  async addCommunication(c: { tenant_id: string; property_id?: string | null; kind: string; channel: string; content: string; response?: string }) {
    const sb = db();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error('Connexion requise.');
    const { error } = await sb.from('tenant_communications').insert({ ...c, user_id: user.id });
    if (error) throw error;
  },
};
