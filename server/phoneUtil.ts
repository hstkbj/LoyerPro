/** Numéro béninois canonique : chiffres sans 00 / 229, et sans le « 01 » de la nouvelle numérotation à 10 chiffres. */
export function canonicalPhone(raw: string): string {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('229')) d = d.slice(3);
  if (d.length === 10 && d.startsWith('01')) d = d.slice(2);
  return d;
}
