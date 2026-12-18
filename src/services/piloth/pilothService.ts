import { getSupabase } from '../supabase/client';
import { currentPeriod } from '../../lib/rentMonths';

export interface Invitation {
  id: string; token: string; user_id: string; property_id: string; label: string; rent_amount: number;
  capacity: number; active: boolean; expires_at: string; created_at: string;
  property?: { title: string; city?: string; neighborhood?: string } | null;
}
export interface JoinRequest {
  id: string; invitation_id: string; full_name: string; phone: string; email?: string | null; profession?: string | null;
  move_in_date: string; pay_online: boolean; id_document_path?: string | null; status: 'pending' | 'approved' | 'rejected';
  created_at: string; invitation?: { label: string; rent_amount: number; property?: { title: string } | null } | null;
}
export interface TenantContractRow {
  contract_id: string; tenant_id: string; property_id: string; property_title: string; rent_amount: number;
  payment_day: number; start_date: string; paid_this_month: number;
}
export interface ReceiptRow {
  id: string; number: string; user_id: string; kind: string; label?: string | null; period_month: string; amount: number;
  paid_at: string; method?: string | null; tenant_id?: string | null; property_id?: string | null; created_at: string;
  tenant?: { full_name: string; phone?: string | null; access_token?: string | null } | null;
  unit_label?: string | null;
  property?: { title: string; address?: string; city?: string; neighborhood?: string } | null;
  owner_name?: string;
}

const db = () => {
  const s = getSupabase();
  if (!s) throw new Error('Base de données non configurée.');
  return s;
};

export const inviteUrl = (token: string) => `${window.location.origin}/invitation/${token}`;
export const tenantSpaceUrl = (token: string) => `${window.location.origin}/mes-quittances/${token}`;

export const pilothService = {
  async listInvitations(): Promise<Invitation[]> {
    const { data, error } = await db().from('tenant_invitations')
      .select('*, property:properties(title, city, neighborhood)').order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as unknown as Invitation[];
  },

  async createInvitation(i: { property_id: string; user_id: string; label: string; rent_amount: number; capacity: number }) {
    const { error } = await db().from('tenant_invitations').insert(i);
    if (error) throw error;
  },

  async setInvitationActive(id: string, active: boolean) {
    const { error } = await db().from('tenant_invitations').update({ active }).eq('id', id);
    if (error) throw error;
  },

  async deleteInvitation(id: string) {
    const { error } = await db().from('tenant_invitations').delete().eq('id', id);
    if (error) throw error;
  },

  async listJoinRequests(): Promise<JoinRequest[]> {
    const { data, error } = await db().from('tenant_join_requests')
      .select('*, invitation:tenant_invitations(label, rent_amount, property:properties(title))')
      .order('created_at', { ascending: false }).limit(300);
    if (error) throw error;
    return (data || []) as unknown as JoinRequest[];
  },

  async approveRequest(id: string, paymentDay: number | null) {
    const { data, error } = await db().rpc('approve_tenant_join_request', { p_request_id: id, p_payment_day: paymentDay });
    if (error) throw error;
    return data as string;
  },

  async rejectRequest(id: string, reason: string) {
    const { error } = await db().from('tenant_join_requests')
      .update({ status: 'rejected', reject_reason: reason || null, decided_at: new Date().toISOString() }).eq('id', id).eq('status', 'pending');
    if (error) throw error;
  },

  async documentUrl(path: string): Promise<string> {
    const { data, error } = await db().storage.from('tenant-documents').createSignedUrl(path, 300);
    if (error || !data?.signedUrl) throw error || new Error('Document introuvable.');
    return data.signedUrl;
  },

  /** Contrats actifs + loyer déjà payé pour le mois en cours (statut Payé / En attente / En retard). */
  async tenantContracts(): Promise<TenantContractRow[]> {
    const supabase = db();
    const { data: contracts, error } = await supabase.from('contracts')
      .select('id, tenant_id, property_id, rent_amount, payment_day, start_date, property:properties(title)')
      .eq('status', 'active').order('start_date', { ascending: false });
    if (error) throw error;
    const list = (contracts || []) as any[];
    if (!list.length) return [];
    const { data: pays } = await supabase.from('payments')
      .select('contract_id, amount, status, kind').in('contract_id', list.map((c) => c.id)).eq('period_month', currentPeriod());
    const paid = new Map<string, number>();
    for (const p of (pays || []) as any[]) {
      if (p.kind && p.kind !== 'rent') continue;
      if (!['received', 'completed', 'paid'].includes(String(p.status))) continue;
      paid.set(p.contract_id, (paid.get(p.contract_id) || 0) + Number(p.amount));
    }
    return list.map((c) => ({
      contract_id: c.id, tenant_id: c.tenant_id, property_id: c.property_id, property_title: c.property?.title || '',
      rent_amount: Number(c.rent_amount), payment_day: c.payment_day ?? 5, start_date: c.start_date, paid_this_month: paid.get(c.id) || 0,
    }));
  },

  /** Loyer restant par mois pour un contrat. */
  async rentPaidByMonth(contractId: string): Promise<Record<string, number>> {
    const { data, error } = await db().from('payments').select('period_month, amount, status, kind').eq('contract_id', contractId);
    if (error) throw error;
    const out: Record<string, number> = {};
    for (const p of (data || []) as any[]) {
      if (p.kind && p.kind !== 'rent') continue;
      if (!['received', 'completed', 'paid'].includes(String(p.status))) continue;
      out[p.period_month] = (out[p.period_month] || 0) + Number(p.amount);
    }
    return out;
  },

  async recordPayments(contractId: string, items: { kind: string; period: string; amount: number; label?: string }[], date: string, method: string, reference?: string) {
    const { data, error } = await db().rpc('record_payments', {
      p_contract: contractId, p_items: items, p_date: date, p_method: method, p_reference: reference || null,
    });
    if (error) throw error;
    return (data || []) as ReceiptRow[];
  },

  async listReceipts(): Promise<ReceiptRow[]> {
    const supabase = db();
    const { data, error } = await supabase.from('receipts')
      .select('*, tenant:tenants(full_name, phone, access_token), property:properties(title, address, city, neighborhood)')
      .order('created_at', { ascending: false }).limit(1000);
    if (error) throw error;
    const rows = (data || []) as unknown as ReceiptRow[];
    try {
      const tids = [...new Set(rows.map((r) => r.tenant_id).filter(Boolean))] as string[];
      if (tids.length) {
        const { data: reqs } = await supabase.from('tenant_join_requests')
          .select('tenant_id, decided_at, invitation:tenant_invitations(label)').in('tenant_id', tids).eq('status', 'approved').order('decided_at', { ascending: true });
        const units = new Map<string, string>();
        (reqs || []).forEach((q: any) => { if (q.tenant_id && q.invitation?.label) units.set(q.tenant_id, q.invitation.label); });
        rows.forEach((r) => { r.unit_label = r.tenant_id ? units.get(r.tenant_id) || null : null; });
      }
    } catch { /* repli : titre du bien */ }
    try {
      const ids = [...new Set(rows.map((r) => r.user_id))];
      if (ids.length) {
        const { data: profs } = await supabase.from('profiles').select('id, full_name, agency_name').in('id', ids);
        const names = new Map((profs || []).map((p: any) => [p.id, p.agency_name || p.full_name]));
        rows.forEach((r) => { r.owner_name = names.get(r.user_id) as string | undefined; });
      }
    } catch { /* le nom du bailleur est facultatif sur la quittance */ }
    return rows;
  },
};

// ------------------------------------------------------------------
// Inscription Piloth : enregistrement du bien et de ses catégories de logements
// ------------------------------------------------------------------
import { propertyService } from '../properties/propertyService';
import {
  draftCategories, draftTitle, kindOf, totalUnits, unitPrice, dayOf, type PropertyDraft,
} from '../../lib/pilothCatalog';

export interface Onboarding {
  current_usage?: string[]; management_rating?: string; wishes?: string[]; suggestion?: string;
}

export interface LotRow {
  id: string; property_id: string; label: string; unit_count: number; rent_amount: number; charges_amount: number; kind?: string | null;
}

export const PENDING_DRAFT_KEY = 'daheemo_piloth_pending';

export const pilothOnboarding = {
  /** Crée le bien, ses catégories (le lien d'invitation de chacune est créé par la base) et mémorise les réponses du propriétaire. */
  async createFromDraft(draft: PropertyDraft, userId: string, onboarding?: Onboarding) {
    const supabase = db();
    const kind = kindOf(draft.kind);
    const cats = draftCategories(draft);
    if (!kind || !cats.length) throw new Error('Le bien est incomplet.');
    const units = totalUnits(cats);
    const occupiedUnits = draft.occupied ? Math.min(units, Number(draft.occupiedUnits) || units) : 0;
    const first = cats[0];

    const property = await propertyService.createProperty({
      user_id: userId,
      title: draftTitle(draft),
      type: kind.type,
      types: [kind.type],
      usage_category: kind.usage,
      usage_categories: [kind.usage],
      country: draft.country,
      city: draft.city.trim(),
      neighborhood: draft.neighborhood.trim(),
      address: draft.street.trim() || undefined,
      price: kind.group === 'apartment' ? Math.min(...cats.map((c) => Number(c.rent) || 0)) : Number(first.rent) || 0,
      charges_amount: kind.group === 'apartment' ? undefined : Number(first.charges) || 0,
      bedrooms: kind.group === 'house' ? first.rooms || 0 : 0,
      rooms: kind.group === 'premises' ? first.rooms || 0 : undefined,
      published: false,
      management_mode: 'pilot',
      total_units: units,
      occupied_units: occupiedUnits,
    } as any);

    const { error } = await supabase.from('rental_lots').insert(cats.map((c, i) => ({
      user_id: userId, property_id: property.id, label: c.label, kind: c.kind, rooms: c.rooms,
      unit_count: c.count, rent_amount: Number(c.rent) || 0, charges_amount: Number(c.charges) || 0, due_day: dayOf(c.dueDay), position: i,
    })));
    if (error) throw new Error(`Les catégories n'ont pas pu être enregistrées : ${error.message}`);

    if (onboarding) {
      const { data: prof } = await supabase.from('profiles').select('onboarding').eq('id', userId).maybeSingle();
      await supabase.from('profiles').update({ onboarding: { ...(prof?.onboarding || {}), ...onboarding } }).eq('id', userId);
    }
    return property;
  },

  async listLots(): Promise<LotRow[]> {
    const { data, error } = await db().from('rental_lots').select('id, property_id, label, unit_count, rent_amount, charges_amount, kind').order('created_at');
    if (error) throw error;
    return (data || []) as LotRow[];
  },

  /** Brouillon conservé quand l'e-mail doit d'abord être confirmé. */
  savePending(draft: PropertyDraft, onboarding: Onboarding) {
    try { localStorage.setItem(PENDING_DRAFT_KEY, JSON.stringify({ draft, onboarding })); } catch { /* stockage indisponible */ }
  },
  async applyPending(userId: string): Promise<boolean> {
    let raw: string | null = null;
    try { raw = localStorage.getItem(PENDING_DRAFT_KEY); } catch { return false; }
    if (!raw) return false;
    try { localStorage.removeItem(PENDING_DRAFT_KEY); } catch { /* ignoré */ }
    try {
      const { draft, onboarding } = JSON.parse(raw);
      await this.createFromDraft(draft, userId, onboarding);
      return true;
    } catch (e) {
      console.warn('[piloth] brouillon non appliqué', e);
      return false;
    }
  },
};

export { unitPrice };
