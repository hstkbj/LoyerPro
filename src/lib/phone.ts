/** Numéro « canonique » (Bénin) : 8 chiffres, que l'on tape +229 01 97 00 00 00, 0197000000 ou 97000000. */
export function canonicalPhone(raw: string): string {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('229')) d = d.slice(3);
  if (d.length === 10 && d.startsWith('01')) d = d.slice(2);
  return d;
}

export const isValidBeninPhone = (raw: string) => /^\d{8}$/.test(canonicalPhone(raw));

/** Les agents n'ont pas toujours d'e-mail : leur identifiant de connexion technique est dérivé du téléphone. */
export const agentLoginEmail = (phone: string) => `agent-${canonicalPhone(phone)}@agents.daheemo.com`;

/** Propriétaire inscrit sans e-mail : identifiant technique dérivé du téléphone. */
export const ownerLoginEmail = (phone: string) => `owner-${canonicalPhone(phone)}@owners.daheemo.com`;
/** Adresses techniques : aucun e-mail réel ne doit leur être envoyé. */
export const isSyntheticEmail = (e?: string | null) => /@(agents|owners|tenants)\.daheemo\.com$/i.test(e || '');
export const tenantLoginEmail = (phone: string) => `tenant-${canonicalPhone(phone)}@tenants.daheemo.com`;
