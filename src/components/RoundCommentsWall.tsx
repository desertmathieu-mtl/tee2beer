import { useMemo, useState } from 'react';
import { Loader2, MessageSquare, Send, SmilePlus, Trash2 } from 'lucide-react';
import {
  REACTION_EMOJIS,
  type Player,
  type ReactionEmoji,
  type RoundComment,
  type RoundCommentReaction,
} from '../lib/database.types';
import { getInitials } from '../lib/format';

interface RoundCommentsWallProps {
  comments: RoundComment[];
  reactions: RoundCommentReaction[];
  playersById: Record<string, Player>;
  currentPlayerId: string | null;
  isCurrentUserOwner: boolean;
  loading: boolean;
  submitting: boolean;
  onAddComment: (body: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onToggleReaction: (commentId: string, emoji: ReactionEmoji) => Promise<void>;
  onSelectPlayer?: (playerId: string) => void;
}

function formatCommentTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fr-CA', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Mur de commentaires d'une partie avec réactions en emoji (100 % inline, zéro modale).
 */
export function RoundCommentsWall({
  comments,
  reactions,
  playersById,
  currentPlayerId,
  isCurrentUserOwner,
  loading,
  submitting,
  onAddComment,
  onDeleteComment,
  onToggleReaction,
  onSelectPlayer,
}: RoundCommentsWallProps) {
  const [draft, setDraft] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [openPickerCommentId, setOpenPickerCommentId] = useState<string | null>(null);

  const reactionsByComment = useMemo(() => {
    const map = new Map<string, RoundCommentReaction[]>();
    for (const r of reactions) {
      const list = map.get(r.comment_id) ?? [];
      list.push(r);
      map.set(r.comment_id, list);
    }
    return map;
  }, [reactions]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    setSubmitError(null);
    try {
      await onAddComment(cleaned);
      setDraft('');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Impossible d'envoyer ton message."
      );
    }
  }

  return (
    <section
      aria-label="Mur de commentaires de la partie"
      className="space-y-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/65 p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <MessageSquare className="h-4 w-4" />
          </span>
          <div>
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--color-ink)]">
              Mur de la partie
              <span className="score-mono ml-1.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--color-muted)] ring-1 ring-slate-200">
                {comments.length}
              </span>
            </h3>
            <p className="text-[11px] text-[var(--color-muted)]">
              Chambrage, coups mythiques &amp; 19e trou
            </p>
          </div>
        </div>
      </div>

      {/* Fil des messages */}
      {loading ? (
        <div className="space-y-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-2xl bg-slate-200/70"
            />
          ))}
        </div>
      ) : comments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-hairline)] bg-white/80 px-4 py-5 text-center">
          <p className="text-xs font-bold text-[var(--color-ink)]">
            Personne n'a encore chambré cette partie
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
            Lance la discussion ci-dessous et réagis avec des emojis !
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {comments.map((comment) => {
            const author = playersById[comment.player_id];
            const authorName = author?.display_name ?? 'Golfeur';
            const canDelete =
              currentPlayerId === comment.player_id || isCurrentUserOwner;
            const commentReactions = reactionsByComment.get(comment.id) ?? [];

            // Agrégation par emoji dans l'ordre du catalogue
            const groupedReactions = REACTION_EMOJIS.map((emoji) => {
              const list = commentReactions.filter((r) => r.emoji === emoji);
              const reactedByMe = Boolean(
                currentPlayerId && list.some((r) => r.player_id === currentPlayerId)
              );
              const names = list
                .map((r) => playersById[r.player_id]?.display_name ?? 'Membre')
                .join(', ');
              return { emoji, count: list.length, reactedByMe, names };
            }).filter((g) => g.count > 0);

            const pickerOpen = openPickerCommentId === comment.id;

            return (
              <li
                key={comment.id}
                data-testid="round-comment-item"
                className="rounded-2xl border border-[var(--color-hairline)] bg-white p-3 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-display text-[11px] font-extrabold text-emerald-800">
                      {getInitials(authorName)}
                    </span>
                    <div className="min-w-0">
                      {author && onSelectPlayer ? (
                        <button
                          type="button"
                          onClick={() => onSelectPlayer(author.id)}
                          className="truncate text-left font-display text-xs font-extrabold text-[var(--color-ink)] underline decoration-emerald-400/70 underline-offset-2 hover:text-emerald-700"
                        >
                          {authorName}
                        </button>
                      ) : (
                        <p className="truncate font-display text-xs font-extrabold text-[var(--color-ink)]">
                          {authorName}
                        </p>
                      )}
                      <p className="text-[10px] font-medium text-[var(--color-muted)]">
                        {formatCommentTimestamp(comment.created_at)}
                      </p>
                    </div>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void onDeleteComment(comment.id)}
                      aria-label="Supprimer ce commentaire"
                      title="Supprimer ce commentaire"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[var(--color-muted)] transition hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--color-ink)] sm:text-[13px]">
                  {comment.body}
                </p>

                {/* Barre de réactions emoji */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {groupedReactions.map((g) => (
                    <button
                      key={g.emoji}
                      type="button"
                      disabled={!currentPlayerId}
                      title={g.names}
                      aria-pressed={g.reactedByMe}
                      onClick={() => void onToggleReaction(comment.id, g.emoji)}
                      className={`score-mono inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-xs font-extrabold transition active:scale-95 ${
                        g.reactedByMe
                          ? 'border-emerald-400 bg-emerald-50 text-emerald-900 shadow-2xs'
                          : 'border-[var(--color-hairline)] bg-[var(--color-linen)]/70 text-[var(--color-ink)] hover:border-emerald-300'
                      }`}
                    >
                      <span aria-hidden="true">{g.emoji}</span>
                      <span>{g.count}</span>
                    </button>
                  ))}

                  {currentPlayerId && (
                    <button
                      type="button"
                      aria-expanded={pickerOpen}
                      aria-label="Ajouter une réaction emoji"
                      onClick={() =>
                        setOpenPickerCommentId((prev) =>
                          prev === comment.id ? null : comment.id
                        )
                      }
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold transition ${
                        pickerOpen
                          ? 'border-amber-400 bg-amber-50 text-amber-900'
                          : 'border-dashed border-slate-300 bg-white text-[var(--color-muted)] hover:border-emerald-400 hover:text-emerald-700'
                      }`}
                    >
                      <SmilePlus className="h-3.5 w-3.5" />
                      <span className="sr-only sm:not-sr-only">Réagir</span>
                    </button>
                  )}
                </div>

                {/* Sélecteur rapide inline des 6 emojis (zéro modale) */}
                {pickerOpen && currentPlayerId && (
                  <div
                    role="group"
                    aria-label="Choisir une réaction"
                    className="mt-2 flex flex-wrap items-center gap-1 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-1.5"
                  >
                    {REACTION_EMOJIS.map((emoji) => {
                      const active = commentReactions.some(
                        (r) =>
                          r.player_id === currentPlayerId && r.emoji === emoji
                      );
                      return (
                        <button
                          key={emoji}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            void onToggleReaction(comment.id, emoji);
                            setOpenPickerCommentId(null);
                          }}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl text-base transition active:scale-90 ${
                            active
                              ? 'bg-emerald-500/20 ring-1 ring-emerald-400'
                              : 'hover:bg-white'
                          }`}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Formulaire d'ajout de commentaire */}
      {currentPlayerId && (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-1.5">
          <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Écrire un commentaire sur cette partie</span>
              <textarea
                id="round-comment-input"
                rows={2}
                maxLength={600}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ajoute un mot sur la partie, un coup de génie ou une excuse…"
                className="w-full resize-none rounded-2xl border border-[var(--color-hairline)] bg-white px-3.5 py-2.5 text-xs font-medium text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-400 focus:outline-none sm:text-[13px]"
              />
            </label>
            <button
              id="round-comment-submit"
              type="submit"
              disabled={submitting || !draft.trim()}
              aria-label="Publier le commentaire"
              className="hero-fairway inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-3.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Publier</span>
                </>
              )}
            </button>
          </div>
          {submitError && (
            <p role="alert" className="text-xs font-bold text-rose-700">
              {submitError}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
