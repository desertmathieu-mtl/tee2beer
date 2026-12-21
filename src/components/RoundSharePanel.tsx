import { useEffect, useState } from 'react';
import { Check, Copy, Download, Loader2, Share2, X } from 'lucide-react';
import type { GeneratedRoundShareImage, RoundShareInput } from '../lib/roundShareImage';

interface RoundSharePanelProps {
  shareInput: RoundShareInput;
  onClose: () => void;
}

/**
 * Panneau inline de partage WhatsApp / réseaux (zéro modale) :
 * - Génère paresseusement une carte image PNG fun avec le vainqueur, le classement et les badges.
 * - Partage directement le fichier PNG via le partage natif mobile (WhatsApp, iMessage, etc.)
 *   ou copie l'image / télécharge sur Desktop.
 */
export function RoundSharePanel({ shareInput, onClose }: RoundSharePanelProps) {
  const [image, setImage] = useState<GeneratedRoundShareImage | null>(null);
  const [generating, setGenerating] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let currentUrl: string | null = null;

    setGenerating(true);
    setError(null);
    setFeedback(null);

    import('../lib/roundShareImage')
      .then(({ generateRoundShareImage }) => generateRoundShareImage(shareInput))
      .then((generated) => {
        if (cancelled) {
          URL.revokeObjectURL(generated.objectUrl);
          return;
        }
        currentUrl = generated.objectUrl;
        setImage(generated);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de générer l'image de partage pour le moment."
        );
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    return () => {
      cancelled = true;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [shareInput]);

  function showToast(msg: string) {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 2800);
  }

  function triggerDownload(target: GeneratedRoundShareImage) {
    const link = document.createElement('a');
    link.href = target.objectUrl;
    link.download = target.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function handleNativeOrWhatsAppShare() {
    if (!image) return;

    // 1. Partage natif de fichier image (Android / iOS → WhatsApp direct avec l'image)
    try {
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [image.file] })
      ) {
        await navigator.share({
          files: [image.file],
          title: image.shareTitle,
          text: image.shareText,
        });
        showToast('Carte partagée !');
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
    }

    // 2. Copie de l'image PNG dans le presse-papiers (Desktop → Ctrl+V dans WhatsApp Web)
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function' &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': image.blob }),
        ]);
        showToast('Image copiée ! Colle-la dans WhatsApp.');
        return;
      }
    } catch {
      // Fallback téléchargement ci-dessous
    }

    // 3. Fallback universel : téléchargement direct du PNG
    triggerDownload(image);
    showToast('Image téléchargée !');
  }

  async function handleCopyText() {
    if (!image) return;
    try {
      await navigator.clipboard.writeText(image.shareText);
      showToast('Résumé texte copié !');
    } catch {
      showToast('Copie indisponible sur cet appareil.');
    }
  }

  return (
    <section
      data-testid="round-share-panel"
      className="space-y-3 rounded-2xl border border-emerald-200 bg-gradient-to-b from-emerald-50/90 to-white p-3.5 shadow-xs sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-emerald-600" />
          <h3 className="font-display text-sm font-extrabold text-[var(--color-ink)]">
            Carte à partager
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l'aperçu de partage"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[var(--color-muted)] ring-1 ring-slate-200 hover:text-[var(--color-ink)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {generating ? (
        <div className="flex flex-col items-center justify-center rounded-2xl bg-[var(--color-linen)] py-12 text-xs font-semibold text-[var(--color-muted)]">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
          <p className="mt-2">Création de ta carte…</p>
        </div>
      ) : error ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
          {error}
        </p>
      ) : image ? (
        <>
          <div className="overflow-hidden rounded-2xl bg-slate-900/5 p-2 ring-1 ring-slate-200/80">
            <img
              src={image.objectUrl}
              alt={`Carte résumé ${image.shareTitle}`}
              className="mx-auto max-h-[460px] w-auto max-w-full rounded-xl object-contain shadow-md"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="share-image-whatsapp-btn"
              type="button"
              onClick={() => void handleNativeOrWhatsAppShare()}
              className="hero-fairway inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 active:scale-[0.99]"
            >
              <Share2 className="h-4 w-4" />
              Partager (WhatsApp…)
            </button>

            <button
              id="download-share-image-btn"
              type="button"
              onClick={() => {
                triggerDownload(image);
                showToast('Image enregistrée !');
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-[var(--color-hairline)] bg-white px-3.5 text-xs font-extrabold text-[var(--color-ink)] transition hover:border-emerald-300"
            >
              <Download className="h-4 w-4 text-emerald-600" />
              Enregistrer
            </button>

            <button
              id="copy-share-text-btn"
              type="button"
              onClick={() => void handleCopyText()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)] px-3.5 text-xs font-bold text-[var(--color-muted)] transition hover:text-[var(--color-ink)]"
            >
              <Copy className="h-3.5 w-3.5" />
              Texte
            </button>
          </div>

          {feedback && (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-extrabold text-emerald-900"
            >
              <Check className="h-3.5 w-3.5" />
              {feedback}
            </p>
          )}
        </>
      ) : null}
    </section>
  );
}
