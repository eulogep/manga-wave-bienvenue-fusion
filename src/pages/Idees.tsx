import { readerAlias } from '@/domain/readerAlias';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, CheckCircle2, Clock, ExternalLink, Lightbulb, Plus, Sparkles } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import InkBackdrop from '@/components/InkBackdrop';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { formatRelativeFrenchDate } from '@/domain/relativeTime';
import {
  IDEA_CATEGORY_LABELS,
  IDEA_STATUS_LABELS,
  sortFeatureIdeas,
  validateIdeaInput,
  type FeatureIdea,
  type IdeaCategory,
  type IdeaStatus,
} from '@/domain/featureIdeas';

const FALLBACK_KEY = 'mw.ideas_fallback.v1';

const dbUntyped = supabase as unknown as {
  from: (table: string) => {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => Promise<{ data: Record<string, unknown>[] | null; error: { code?: string; message?: string } | null }>;
      eq: (col: string, val: string) => Promise<{ data: Record<string, unknown>[] | null; error: { code?: string; message?: string } | null }>;
    };
    insert: (row: Record<string, unknown>) => {
      select: () => {
        single: () => Promise<{ data: Record<string, unknown> | null; error: { code?: string; message?: string } | null }>;
      };
    };
    update: (patch: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{ error: { message?: string } | null }>;
    };
    delete: () => {
      eq: (col: string, val: string) => {
        eq: (col2: string, val2: string) => Promise<{ error: { message?: string } | null }>;
      };
    };
  };
};

function readFallbackIdeas(): FeatureIdea[] {
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FeatureIdea[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallbackIdeas(items: FeatureIdea[]) {
  try {
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors.
  }
}

const isMissingTableError = (error: { code?: string; message?: string } | null) =>
  Boolean(error && (error.code === '42P01' || /does not exist|not found/i.test(error.message || '')));

const statusBadgeClass: Record<IdeaStatus, string> = {
  proposed: 'border-white/15 bg-white/5 text-white/70',
  planned: 'border-[var(--mw-accent-blue)]/40 bg-[var(--mw-accent-blue)]/15 text-[var(--mw-accent-blue)]',
  shipped: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
};

const Idees = () => {
  useDocumentMetadata(formatDocumentTitle('Boîte à idées'));
  const { user, memberRole } = useAuth();
  const { toast } = useToast();

  const [ideas, setIdeas] = useState<FeatureIdea[]>([]);
  const [loading, setLoading] = useState(true);
  const [remoteMode, setRemoteMode] = useState<'supabase' | 'local'>('supabase');
  const [categoryFilter, setCategoryFilter] = useState<IdeaCategory | 'all'>('all');
  const [sort, setSort] = useState<'votes' | 'recent' | 'shipped'>('votes');

  const [formOpen, setFormOpen] = useState(false);
  const [category, setCategory] = useState<IdeaCategory>('series');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadIdeas = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await dbUntyped
        .from('feature_ideas')
        .select('id,user_id,author_label,category,title,description,reference_url,status,votes_count,created_at')
        .order('votes_count', { ascending: false });

      if (error) {
        if (isMissingTableError(error)) {
          setRemoteMode('local');
          setIdeas(readFallbackIdeas());
          return;
        }
        throw error;
      }

      const votedSet = new Set<string>();
      if (user) {
        const votesRes = await dbUntyped
          .from('feature_idea_votes')
          .select('idea_id')
          .eq('user_id', user.id);
        for (const row of votesRes.data || []) {
          if (row.idea_id) votedSet.add(String(row.idea_id));
        }
      }

      setRemoteMode('supabase');
      setIdeas(
        (data || []).map((row) => ({
          id: String(row.id),
          userId: String(row.user_id),
          authorLabel: String(row.author_label || 'Lecteur'),
          category: (row.category as IdeaCategory) || 'feature',
          title: String(row.title),
          description: row.description ? String(row.description) : null,
          referenceUrl: row.reference_url ? String(row.reference_url) : null,
          status: (row.status as IdeaStatus) || 'proposed',
          votesCount: Number(row.votes_count || 0),
          hasVoted: votedSet.has(String(row.id)),
          createdAt: String(row.created_at),
        })),
      );
    } catch {
      setRemoteMode('local');
      setIdeas(readFallbackIdeas());
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadIdeas();
  }, [loadIdeas]);

  const visibleIdeas = useMemo(
    () => sortFeatureIdeas(ideas, sort, categoryFilter),
    [categoryFilter, ideas, sort],
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user && remoteMode === 'supabase') {
      toast({ variant: 'destructive', title: 'Connexion requise', description: 'Connecte-toi pour proposer une idée.' });
      return;
    }

    const validation = validateIdeaInput({ category, title, description, referenceUrl });
    if (validation.valid === false) {
      toast({ variant: 'destructive', title: 'Idée invalide', description: 'error' in validation ? validation.error : 'Champs invalides.' });
      return;
    }

    setSubmitting(true);
    const authorLabel = user ? readerAlias(user.id) : 'Invité';

    try {
      if (remoteMode === 'local') {
        const localIdea: FeatureIdea = {
          id: `local-${Date.now()}`,
          userId: user?.id || 'local',
          authorLabel,
          category: validation.value.category,
          title: validation.value.title,
          description: validation.value.description,
          referenceUrl: validation.value.referenceUrl,
          status: 'proposed',
          votesCount: 1,
          hasVoted: true,
          createdAt: new Date().toISOString(),
        };
        const next = [localIdea, ...ideas];
        setIdeas(next);
        writeFallbackIdeas(next);
      } else {
        const { data, error } = await dbUntyped
          .from('feature_ideas')
          .insert({
            user_id: user?.id,
            author_label: authorLabel,
            category: validation.value.category,
            title: validation.value.title,
            description: validation.value.description,
            reference_url: validation.value.referenceUrl,
          })
          .select()
          .single();
        if (error) {
          toast({ variant: 'destructive', title: 'Impossible d’envoyer l’idée', description: error.message });
          return;
        }
        if (data?.id) {
          await loadIdeas();
        }
      }

      setTitle('');
      setDescription('');
      setReferenceUrl('');
      setFormOpen(false);
      toast({ title: 'Idée publiée !', description: 'Tes amis peuvent maintenant voter pour elle.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleVote = async (idea: FeatureIdea) => {
    if (!user && remoteMode === 'supabase') {
      toast({ title: 'Connecte-toi pour voter', description: 'Chaque membre dispose d’un vote par idée.' });
      return;
    }

    const nextVoted = !idea.hasVoted;
    const optimistic = ideas.map((entry) =>
      entry.id === idea.id
        ? {
            ...entry,
            hasVoted: nextVoted,
            votesCount: Math.max(0, entry.votesCount + (nextVoted ? 1 : -1)),
          }
        : entry,
    );
    setIdeas(optimistic);

    if (remoteMode === 'local') {
      writeFallbackIdeas(optimistic);
      return;
    }

    try {
      if (nextVoted) {
        await dbUntyped
          .from('feature_idea_votes')
          .insert({ idea_id: idea.id, user_id: user?.id })
          .select()
          .single();
      } else {
        await dbUntyped
          .from('feature_idea_votes')
          .delete()
          .eq('idea_id', idea.id)
          .eq('user_id', user?.id || '');
      }
    } catch {
      setIdeas(ideas);
      toast({ variant: 'destructive', title: 'Vote non enregistré', description: 'Réessaie dans un instant.' });
    }
  };

  const handleAdminStatus = async (ideaId: string, status: IdeaStatus) => {
    const next = ideas.map((entry) => (entry.id === ideaId ? { ...entry, status } : entry));
    setIdeas(next);
    if (remoteMode === 'local') {
      writeFallbackIdeas(next);
      return;
    }
    const { error } = await dbUntyped.from('feature_ideas').update({ status }).eq('id', ideaId);
    if (error) {
      setIdeas(ideas);
      toast({ variant: 'destructive', title: 'Statut non modifié', description: error.message });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-white">
      <Header />
      <main className="flex-1 section-padding py-10 md:py-14">
        <div className="container mx-auto space-y-8">
          <section className="relative overflow-hidden rounded-sm border border-[var(--mw-border)] p-6 md:p-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <InkBackdrop mood="merveille" tone="night" focus={{ x: 0.82, y: 0.45 }} />
            <div className="relative z-10" data-quiet>
              <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--mw-accent-blue)]">
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" /> Cercle Manga Wave
              </p>
              <h1 className="font-editorial text-3xl uppercase md:text-5xl">
                Boîte à <span className="text-[var(--mw-accent-coral)]">idées</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[var(--mw-text-secondary)]">
                Propose des séries à ajouter, signale une source à réparer ou suggère la prochaine fonctionnalité. Vote (+1) pour ce que tu veux voir en premier.
              </p>
            </div>
            <Button onClick={() => setFormOpen((open) => !open)} className="relative z-10 btn-gradient rounded-sm">
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              {formOpen ? 'Fermer le formulaire' : 'Proposer une idée'}
            </Button>
          </section>

          {remoteMode === 'local' && (
            <div className="rounded-sm border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100">
              Mode local actif sur cet appareil (en attendant l’application de la migration SQL <code className="text-white">v4_7</code> dans Supabase).
            </div>
          )}

          {formOpen && (
            <form onSubmit={handleSubmit} className="space-y-4 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-5 md:p-6">
              <h2 className="text-lg font-bold">Nouvelle suggestion</h2>
              <div className="grid gap-4 md:grid-cols-[200px_minmax(0,1fr)]">
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/70">Catégorie</span>
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value as IdeaCategory)}
                    className="h-10 w-full rounded-sm border border-white/20 bg-black/30 px-3 text-sm text-white"
                  >
                    {Object.entries(IDEA_CATEGORY_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/70">Titre (obligatoire)</span>
                  <Input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Ex. Ajouter Omniscient Reader en VF, mode lecture nuit…"
                    maxLength={140}
                    required
                    className="bg-black/30 border-white/20"
                  />
                </label>
              </div>
              <label className="block space-y-1.5 text-xs">
                <span className="text-white/70">Détails (optionnel)</span>
                <Textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Explique pourquoi ce serait top pour le cercle…"
                  maxLength={600}
                  rows={3}
                  className="bg-black/30 border-white/20"
                />
              </label>
              <label className="block space-y-1.5 text-xs">
                <span className="text-white/70">Lien de référence (optionnel, https://…)</span>
                <Input
                  type="url"
                  value={referenceUrl}
                  onChange={(event) => setReferenceUrl(event.target.value)}
                  placeholder="https://mangadex.org/title/…"
                  className="bg-black/30 border-white/20"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-3">
                {!user && remoteMode === 'supabase' ? (
                  <p className="text-xs text-white/60">
                    <Link to="/auth?redirect=/idees" className="text-[var(--mw-accent-coral)] underline">Connecte-toi</Link> pour publier ton idée.
                  </p>
                ) : <span />}
                <Button type="submit" disabled={submitting} className="btn-gradient rounded-sm px-6">
                  {submitting ? 'Envoi…' : 'Publier'}
                </Button>
              </div>
            </form>
          )}

          {/* Filters & Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par catégorie">
              {(['all', 'series', 'feature', 'source', 'design'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={categoryFilter === cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    categoryFilter === cat
                      ? 'border-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/20 text-white'
                      : 'border-white/15 bg-white/[0.03] text-white/70 hover:text-white'
                  }`}
                >
                  {cat === 'all' ? 'Toutes' : IDEA_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-1 text-xs">
              <button
                type="button"
                onClick={() => setSort('votes')}
                className={`rounded-sm px-3 py-1.5 font-semibold ${sort === 'votes' ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'}`}
              >
                <Sparkles className="mr-1 inline h-3 w-3" /> Top votes
              </button>
              <button
                type="button"
                onClick={() => setSort('recent')}
                className={`rounded-sm px-3 py-1.5 font-semibold ${sort === 'recent' ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'}`}
              >
                <Clock className="mr-1 inline h-3 w-3" /> Récentes
              </button>
              <button
                type="button"
                onClick={() => setSort('shipped')}
                className={`rounded-sm px-3 py-1.5 font-semibold ${sort === 'shipped' ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'}`}
              >
                <CheckCircle2 className="mr-1 inline h-3 w-3" /> Livrées
              </button>
            </div>
          </div>

          {/* Ideas List */}
          {loading ? (
            <p className="py-12 text-center text-sm text-[var(--mw-text-secondary)]">Chargement des idées…</p>
          ) : visibleIdeas.length === 0 ? (
            <div className="rounded-sm border border-dashed border-white/15 p-10 text-center">
              <Lightbulb className="mx-auto mb-3 h-10 w-10 text-white/30" aria-hidden="true" />
              <p className="text-sm text-[var(--mw-text-secondary)]">Aucune idée dans cette vue pour le moment.</p>
              <Button variant="outline" className="mt-4 border-white/20" onClick={() => setFormOpen(true)}>
                Proposer la première idée
              </Button>
            </div>
          ) : (
            <ul className="space-y-3">
              {visibleIdeas.map((idea) => (
                <li
                  key={idea.id}
                  className="flex items-start gap-4 rounded-sm border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4 transition-colors hover:border-white/25"
                >
                  <button
                    type="button"
                    onClick={() => void handleToggleVote(idea)}
                    aria-pressed={idea.hasVoted}
                    aria-label={`${idea.hasVoted ? 'Retirer mon vote' : 'Voter'} pour ${idea.title}`}
                    className={`flex min-w-[54px] flex-col items-center justify-center rounded-sm border px-2 py-2 text-xs font-bold transition-colors ${
                      idea.hasVoted
                        ? 'border-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/20 text-white'
                        : 'border-white/15 bg-black/25 text-white/75 hover:border-[var(--mw-accent-coral)]/60'
                    }`}
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    <span className="mt-0.5 tabular-nums">{idea.votesCount}</span>
                  </button>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="border-white/15 text-[10px]">
                        {IDEA_CATEGORY_LABELS[idea.category]}
                      </Badge>
                      <Badge variant="outline" className={`text-[10px] ${statusBadgeClass[idea.status]}`}>
                        {IDEA_STATUS_LABELS[idea.status]}
                      </Badge>
                    </div>
                    <h2 className="text-base font-bold text-white">{idea.title}</h2>
                    {idea.description && (
                      <p className="text-sm leading-6 text-[var(--mw-text-secondary)]">{idea.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-white/50">
                      <span>Par {idea.authorLabel}</span>
                      <span>· {formatRelativeFrenchDate(idea.createdAt) || 'récent'}</span>
                      {idea.referenceUrl && (
                        <a
                          href={idea.referenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--mw-accent-blue)] hover:underline"
                        >
                          Lien <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {memberRole === 'admin' && (
                        <select
                          aria-label={`Statut de ${idea.title}`}
                          value={idea.status}
                          onChange={(event) => void handleAdminStatus(idea.id, event.target.value as IdeaStatus)}
                          className="ml-auto rounded-sm border border-white/15 bg-black/40 px-2 py-1 text-[11px] text-white"
                        >
                          {Object.entries(IDEA_STATUS_LABELS).map(([key, label]) => (
                            <option key={key} value={key}>{label}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Idees;
