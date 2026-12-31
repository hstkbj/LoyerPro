import { getSupabase } from '../supabase/client';
import { adminFetch } from '../admin/adminApi';

export type ReportRow = { id: string; number: string; verify_code: string; kind: string; title: string; period_start: string; period_end: string; automatic: boolean; created_at: string; tenant_id: string | null; property_id: string | null };

export const reportService = {
  async list(): Promise<ReportRow[]> {
    const { data, error } = await getSupabase()!.from('reports').select('id, number, verify_code, kind, title, period_start, period_end, automatic, created_at, tenant_id, property_id').order('created_at', { ascending: false });
    if (error) throw new Error(`${error.message} (la migration 0028 est-elle appliquée ?)`);
    return (data || []) as ReportRow[];
  },
  async get(id: string) {
    const { data, error } = await getSupabase()!.from('reports').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data as (ReportRow & { snapshot: any; content_hash: string }) | null;
  },
  generate(body: { kind: string; start: string; end: string; property_id?: string; tenant_id?: string }) {
    return adminFetch<{ id: string; number: string }>('/api/reports/generate', { method: 'POST', body: JSON.stringify(body) });
  },
  async verify(code: string) {
    const { data, error } = await getSupabase()!.rpc('verify_report', { p_code: code });
    if (error) throw new Error(error.message);
    return ((data || [])[0] || null) as null | { number: string; owner_masked: string; created_at: string; title: string; period_start: string; period_end: string; content_hash: string; authentic: boolean };
  },
};
