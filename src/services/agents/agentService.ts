import { getSupabase } from '../supabase/client';

export interface AgentCommission { id: string; agent_id: string; property_id?: string | null; label: string; amount: number; status: 'pending' | 'validated' | 'rejected'; created_at: string; validated_at?: string | null; }
export interface AgentPayout { id: string; agent_id: string; amount: number; method: string; phone: string; status: 'pending' | 'paid' | 'rejected'; note?: string | null; created_at: string; processed_at?: string | null; }

const sb = () => { const s = getSupabase(); if (!s) throw new Error('Service indisponible.'); return s; };

export const agentService = {
  async register(body: Record<string, unknown>): Promise<{ login_email: string }> {
    const res = await fetch('/api/agents/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new Error(j?.error || `Erreur ${res.status}`);
    return j;
  },
  async commissions(agentId: string): Promise<AgentCommission[]> {
    const { data, error } = await sb().from('agent_commissions').select('*').eq('agent_id', agentId).order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as AgentCommission[];
  },
  async payouts(agentId: string): Promise<AgentPayout[]> {
    const { data, error } = await sb().from('agent_payout_requests').select('*').eq('agent_id', agentId).order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as AgentPayout[];
  },
  async balance(): Promise<number> {
    const { data, error } = await sb().rpc('agent_balance');
    if (error) throw error;
    return Number(data || 0);
  },
  async declareCommission(agentId: string, label: string, amount: number, propertyId?: string | null) {
    const { error } = await sb().from('agent_commissions').insert({ agent_id: agentId, label, amount, property_id: propertyId || null });
    if (error) throw error;
  },
  async deleteCommission(id: string) {
    const { error } = await sb().from('agent_commissions').delete().eq('id', id);
    if (error) throw error;
  },
  async requestPayout(amount: number, method: string, phone: string) {
    const { error } = await sb().rpc('request_agent_payout', { p_amount: amount, p_method: method, p_phone: phone });
    if (error) throw new Error(error.message);
  },
};
