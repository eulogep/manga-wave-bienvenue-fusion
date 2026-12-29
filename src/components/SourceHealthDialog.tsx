import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Activity, RefreshCw } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getExtractorHealth } from '@/integrations/common/extractorClient';
import { getSuwayomiSourcesStatus } from '@/integrations/suwayomi/client';
import {
  presentSourceHealthList,
  type SourceHealthStatus,
} from '@/domain/sourceHealthPresentation';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const STATUS_DOT: Record<SourceHealthStatus, string> = {
  healthy: 'bg-emerald-400',
  idle: 'bg-sky-400',
  degraded: 'bg-amber-400',
  blocked: 'bg-rose-500',
};

const LANGUAGE_BADGE_STYLE: Record<'FR' | 'MULTI' | 'EN', string> = {
  FR: 'border-[var(--mw-accent-coral)]/40 bg-[var(--mw-accent-coral)]/15 text-[var(--mw-accent-coral-soft)]',
  MULTI: 'border-[var(--mw-accent-blue)]/40 bg-[var(--mw-accent-blue)]/15 text-[var(--mw-accent-blue)]',
  EN: 'border-white/15 bg-white/5 text-white/70',
};

const formatTimestamp = (value: string | null) => {
  if (!value) return 'Jamais sollicitée';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
};

export function SourceHealthDialog({ open, onOpenChange }: Props) {
  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['extractor', 'health'],
    queryFn: getExtractorHealth,
    enabled: open,
    staleTime: 15_000,
    retry: 1,
  });

  const suwayomiStatus = useQuery({
    queryKey: ['suwayomi', 'sources'],
    queryFn: () => getSuwayomiSourcesStatus(false),
    enabled: open,
    staleTime: 60_000,
  });

  const sources = presentSourceHealthList(data || []);
  const activeFrCount = sources.filter(
    (source) => source.languageBadge === 'FR' && source.status !== 'blocked',
  ).length;
  const totalFrCount = sources.filter((source) => source.languageBadge === 'FR').length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl border-[var(--mw-border)] bg-[var(--mw-surface)] text-white">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2 font-editorial text-xl">
                <Activity className="h-5 w-5 text-[var(--mw-accent-coral)]" />
                État des sources
              </DialogTitle>
              <DialogDescription className="mt-1 text-[var(--mw-text-secondary)]">
                Disponibilité en direct des connecteurs FR, multilingues et EN.
                {totalFrCount > 0 && ` (${activeFrCount}/${totalFrCount} sources FR disponibles)`}
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-white/15 bg-white/5 text-white hover:bg-white/10"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Actualiser
            </Button>
          </div>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
          {isLoading ? (
            <p className="py-8 text-center text-sm text-white/60">Vérification des connecteurs…</p>
          ) : isError ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
              {error instanceof Error ? error.message : 'Impossible de joindre le backend d’extraction.'}
            </div>
          ) : (
            sources.map((source) => (
              <div
                key={source.sourceId}
                className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/20 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT[source.status]}`} aria-hidden="true" />
                    <span className="truncate text-sm font-semibold text-white">{source.displayName}</span>
                    <span className={`rounded border px-1.5 py-0.5 text-xs font-bold tracking-wider ${LANGUAGE_BADGE_STYLE[source.languageBadge]}`}>
                      {source.languageBadge}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-white/55">
                    {source.statusLabel}
                    {source.averageLatencyMs > 0 ? ` · ${source.averageLatencyMs} ms` : ''}
                    {source.successRatePercent !== null ? ` · ${source.successRatePercent}% succès` : ''}
                  </p>
                  {source.lastError && source.status !== 'healthy' && (
                    <p className="mt-1 truncate text-[11px] text-amber-300/80" title={source.lastError}>
                      {source.lastError}
                    </p>
                  )}
                  {source.sourceId === 'suwayomi' && (suwayomiStatus.data?.sources || []).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(suwayomiStatus.data?.sources || []).map((ext) => (
                        <Link
                          key={ext.id}
                          to={`/sources?ext=${encodeURIComponent(ext.id)}`}
                          onClick={() => onOpenChange(false)}
                          className="rounded border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-200 hover:border-emerald-300"
                        >
                          {ext.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-0.5">
                  <span className="font-mono text-xs font-semibold text-[var(--mw-accent-blue)]">
                    {source.score}/100
                  </span>
                  <span className="text-xs text-white/60">
                    {formatTimestamp(source.lastSuccessAt)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
