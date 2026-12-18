import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Flame, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  evaluateReadingQuests,
  type ReadingQuestProgressInput,
} from '@/domain/readingQuests';

type Props = {
  progress: ReadingQuestProgressInput;
  compact?: boolean;
};

export function ReadingQuestsCard({ progress, compact = false }: Props) {
  const { quests, rank } = evaluateReadingQuests(progress);
  const displayed = compact ? quests.slice(0, 4) : quests;

  return (
    <section className="rounded-2xl border border-white/10 bg-[#0f1520]/85 p-5" aria-labelledby="reading-quests-heading">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--mw-accent-coral)]">
            <Award className="h-3.5 w-3.5" aria-hidden="true" />
            Niveau {rank.level} · {rank.rankTitle}
          </p>
          <h2 id="reading-quests-heading" className="font-editorial text-2xl uppercase text-white">
            Quêtes & Défis ({rank.completedCount}/{rank.totalCount})
          </h2>
        </div>

        <div className="min-w-[180px] text-right">
          <p className="font-mono text-xs font-semibold text-[var(--mw-accent-blue)]">
            {rank.totalXp} XP {rank.levelProgressPercent < 100 ? `/ ${rank.nextLevelXp} XP` : '· Rang Max'}
          </p>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-[var(--mw-accent-coral)] to-[var(--mw-accent-blue)] transition-all duration-300"
              style={{ width: `${rank.levelProgressPercent}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {displayed.map((quest) => (
          <article
            key={quest.id}
            className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
              quest.completed
                ? 'border-emerald-400/35 bg-emerald-500/10'
                : 'border-white/10 bg-black/25'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {quest.completed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : quest.category === 'weekly' ? (
                    <Flame className="h-4 w-4 shrink-0 text-[var(--mw-accent-coral)]" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4 shrink-0 text-[var(--mw-accent-blue)]" aria-hidden="true" />
                  )}
                  <h3 className="text-sm font-bold text-white">{quest.title}</h3>
                </div>
                <Badge
                  variant="outline"
                  className={quest.completed
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-[10px] text-emerald-300'
                    : 'border-white/15 text-[10px] text-white/70'}
                >
                  +{quest.xp} XP
                </Badge>
              </div>
              <p className="mt-1.5 text-xs text-white/60">{quest.description}</p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono text-white/70">
                  {quest.current} / {quest.target}
                </span>
                {!quest.completed ? (
                  <Link to={quest.ctaPath} className="font-semibold text-[var(--mw-accent-blue)] hover:underline">
                    {quest.ctaLabel} →
                  </Link>
                ) : (
                  <span className="font-semibold text-emerald-300">Terminée</span>
                )}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full transition-all ${quest.completed ? 'bg-emerald-400' : 'bg-[var(--mw-accent-coral)]'}`}
                  style={{ width: `${quest.progressPercent}%` }}
                />
              </div>
            </div>
          </article>
        ))}
      </div>

      {compact && (
        <div className="mt-4 text-right">
          <Link to="/quests" className="text-xs font-semibold text-[var(--mw-accent-blue)] hover:underline">
            Voir toutes les quêtes →
          </Link>
        </div>
      )}
    </section>
  );
}
