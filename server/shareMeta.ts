import type express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

// ------------------------------------------------------------------
// Partage d'une annonce : Facebook, WhatsApp, Instagram, X… lisent la page SANS exécuter
// le JavaScript du site. Pour que l'aperçu montre le titre, la description et la première
// photo de l'annonce (et non ceux de l'accueil), le serveur renvoie la page de l'application
// avec les balises Open Graph de l'annonce déjà écrites dans le <head>.
// ------------------------------------------------------------------

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

let templateCache: { html: string; at: number } | null = null;

async function loadTemplate(origin: string): Promise<string | null> {
  if (templateCache && Date.now() - templateCache.at < 10 * 60_000) return templateCache.html;
  let html: string | null = null;
  for (const candidate of [path.join(process.cwd(), 'dist', 'index.html'), path.join(process.cwd(), 'index.html')]) {
    try {
      const txt = await fs.readFile(candidate, 'utf8');
      // L'index.html de développement ne charge pas le build : on ne s'en sert pas.
      if (txt.includes('/assets/')) { html = txt; break; }
    } catch { /* essai suivant */ }
  }
  if (!html) {
    try {
      const r = await fetch(`${origin}/index.html`, { headers: { 'x-share-meta': '1' } });
      if (r.ok) html = await r.text();
    } catch { /* indisponible */ }
  }
  if (html) templateCache = { html, at: Date.now() };
  return html;
}

function originOf(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\//.test(configured)) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  return `${proto}://${host}`;
}

function stripTags(input: string): string {
  return input.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 25)).replace(/[,.;:\s]+$/, '') + '…';
}

function withMeta(html: string, tags: string, title: string): string {
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/gi, '')
    .replace(/<meta\s+(?:property|name)="(?:og|twitter):[^"]*"[^>]*>/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>/gi, '')
    .replace(/<meta\s+name="robots"[^>]*>/gi, '');
  out = out.replace(/<\/head>/i, `<title>${esc(title)}</title>\n${tags}\n</head>`);
  return out;
}

export function registerShareRoutes(app: express.Express) {
  app.get('/properties/:slug', async (req, res) => {
    const origin = originOf(req);
    const slug = String(req.params.slug || '').slice(0, 200);

    const template = await loadTemplate(origin);
    if (!template) {
      // Dernier recours : on renvoie vers la page de l'application.
      return res.redirect(302, `/?p=${encodeURIComponent(slug)}`);
    }

    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    let property: any = null;
    if (url && key && slug) {
      try {
        const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug);
        const q = admin.from('properties').select('title, description, photos, city, neighborhood, price, currency, types, type, published, status');
        const { data } = isUuid ? await q.or(`slug.eq.${slug},id.eq.${slug}`).maybeSingle() : await q.eq('slug', slug).maybeSingle();
        // Un brouillon ou un bien loué n'est jamais partagé avec ses informations.
        if (data && data.published && data.status !== 'rented') property = data;
      } catch (e) {
        console.error('share meta lookup failed:', e);
      }
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');

    if (!property) {
      // Annonce absente ou retirée : le site affichera « Ce bien n'est plus disponible ».
      res.setHeader('Cache-Control', 'public, s-maxage=60');
      const tags = [
        '<meta name="robots" content="noindex, nofollow" />',
        '<meta property="og:site_name" content="Daheemo" />',
        '<meta property="og:title" content="Cette annonce n\'est plus disponible" />',
        '<meta property="og:description" content="Découvrez d\'autres logements disponibles sur Daheemo." />',
        `<meta property="og:image" content="${esc(origin)}/og-image-daheemo.png" />`,
      ].join('\n');
      return res.status(200).send(withMeta(template, tags, "Annonce indisponible | Daheemo"));
    }

    const types: string[] = Array.isArray(property.types) && property.types.length ? property.types : [property.type].filter(Boolean);
    const currency = ['XOF', 'XAF', '', null, undefined].includes(property.currency) ? 'FCFA' : String(property.currency);
    const price = `${new Intl.NumberFormat('fr-FR').format(Number(property.price) || 0).replace(/ | /g, ' ')} ${currency}/mois`;
    const where = [property.neighborhood, property.city].filter(Boolean).join(', ');
    const own = stripTags(String(property.description || ''));
    const description = shorten(own ? `${own}` : `${types.join(', ')}${where ? ` à ${where}` : ''}`, 200) + ` · ${price}`;

    const photo = Array.isArray(property.photos) ? property.photos.find((p: string) => /^https:\/\//.test(p)) : null;
    const image = photo || `${origin}/og-image-daheemo.png`;
    const pageUrl = `${origin}/properties/${encodeURIComponent(slug)}`;
    const title = String(property.title);

    const tags = [
      `<meta name="description" content="${esc(description)}" />`,
      '<meta name="robots" content="index, follow, max-image-preview:large" />',
      `<link rel="canonical" href="${esc(pageUrl)}" />`,
      '<meta property="og:site_name" content="Daheemo" />',
      '<meta property="og:locale" content="fr_FR" />',
      '<meta property="og:type" content="article" />',
      `<meta property="og:title" content="${esc(title)}" />`,
      `<meta property="og:description" content="${esc(description)}" />`,
      `<meta property="og:url" content="${esc(pageUrl)}" />`,
      `<meta property="og:image" content="${esc(image)}" />`,
      `<meta property="og:image:alt" content="${esc(title)}" />`,
      '<meta name="twitter:card" content="summary_large_image" />',
      `<meta name="twitter:title" content="${esc(title)}" />`,
      `<meta name="twitter:description" content="${esc(description)}" />`,
      `<meta name="twitter:image" content="${esc(image)}" />`,
    ].join('\n');

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.status(200).send(withMeta(template, tags, `${title} | Daheemo`));
  });
}
