-- 0022 : Les visiteurs (non connectés) peuvent voir le nom de l'agence/agent et le
-- numéro WhatsApp de l'annonceur d'une annonce PUBLIÉE (et rien d'autre : ni email,
-- ni documents). La table profiles reste fermée au public.
create or replace function public.get_property_advertiser(p_property_id uuid)
returns table(full_name text, agency_name text, phone text, verification_status text)
language sql stable security definer set search_path = public as $$
  select pr.full_name, pr.agency_name, pr.phone, pr.verification_status
  from public.properties p
  join public.profiles pr on pr.id = p.user_id
  where p.id = p_property_id and p.published
$$;
grant execute on function public.get_property_advertiser(uuid) to anon, authenticated;
