import React, { useState } from 'react';
import { Check, Facebook, Link2, MessageCircle, Share2 } from 'lucide-react';

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16.6 2h-3.2v13.3a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V9.2a6.1 6.1 0 1 0 5.2 6V8.6a7.6 7.6 0 0 0 4.4 1.4V6.8a4.4 4.4 0 0 1-4.4-4.8z" />
    </svg>
  );
}

interface ShareProps {
  title: string;
  /** Description complète de l'annonce, utilisée comme légende de partage. */
  description?: string;
  /** Texte court : ville, prix… */
  summary: string;
  /** Chemin de la page, ex. /properties/ma-villa */
  path: string;
}

const btn =
  'flex h-10 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600';

/** Partage d'un bien : WhatsApp, Facebook, TikTok (via le menu de partage du téléphone ou copie du lien). */
export function ShareProperty({ title, description, summary, path }: ShareProps) {
  const [notice, setNotice] = useState('');
  const url = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
  const text = `${title} – ${summary}`;
  const facebookQuote = [title, description || summary, description ? summary : '']
    .filter(Boolean)
    .join('\n\n');
  const canNativeShare = typeof navigator !== 'undefined' && typeof (navigator as any).share === 'function';

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 4000);
  };

  const copy = async (): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }
  };

  const open = (href: string) => window.open(href, '_blank', 'noopener,noreferrer,width=640,height=600');

  const whatsapp = () => open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`);
  const facebook = () => open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(facebookQuote)}`);

  // TikTok n'offre pas de lien de partage web : sur mobile on ouvre le menu de partage du
  // téléphone (TikTok y figure), sinon on copie le lien à coller dans une story, un message ou la bio.
  const tiktok = async () => {
    if (canNativeShare) {
      try {
        await (navigator as any).share({ title, text, url });
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }
    const ok = await copy();
    flash(ok ? 'Lien copié : collez-le dans votre vidéo TikTok, un message ou votre bio.' : `Copiez ce lien : ${url}`);
    window.open('https://www.tiktok.com/', '_blank', 'noopener,noreferrer');
  };

  const copyLink = async () => {
    const ok = await copy();
    flash(ok ? 'Lien copié dans le presse-papiers.' : `Copiez ce lien : ${url}`);
  };

  return (
    <div className="space-y-2" aria-label="Partager cette annonce">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        <Share2 className="h-3.5 w-3.5 text-brand-600" /> Partager cette annonce
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={whatsapp} className={btn}>
          <MessageCircle className="h-4 w-4 text-[#25D366]" /> WhatsApp
        </button>
        <button type="button" onClick={facebook} className={btn}>
          <Facebook className="h-4 w-4 text-[#1877F2]" /> Facebook
        </button>
        <button type="button" onClick={tiktok} className={btn}>
          <TikTokIcon className="h-4 w-4 text-slate-900" /> TikTok
        </button>
        <button type="button" onClick={copyLink} className={btn}>
          {notice.startsWith('Lien copié dans') ? <Check className="h-4 w-4 text-emerald-600" /> : <Link2 className="h-4 w-4 text-slate-500" />} Copier le lien
        </button>
      </div>
      {notice && (
        <p role="status" className="rounded-md bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
          {notice}
        </p>
      )}
    </div>
  );
}
