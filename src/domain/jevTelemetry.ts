export type SourceTelemetryEvent = {
  sourceId: string;
  operation: 'search' | 'detail' | 'chapters' | 'pages' | 'fallback';
  language: string;
  succeeded: boolean;
  fallbackFrom?: string | null;
  latencyMs?: number | null;
};

export type JevSourceCalibration = {
  sourceId: string;
  samples: number;
  successRate: number;
  averageLatencyMs: number;
  fallbackCount: number;
};

export type JevCalibrationSummary = {
  totalSamples: number;
  readyForAutonomyEvaluation: boolean;
  minRequiredSamples: number;
  sources: JevSourceCalibration[];
};

export const MIN_JEV_CALIBRATION_SAMPLES = 100;

export function summarizeJevTelemetry(
  events: SourceTelemetryEvent[],
  minRequiredSamples = MIN_JEV_CALIBRATION_SAMPLES,
): JevCalibrationSummary {
  const grouped = new Map<string, {
    samples: number;
    successes: number;
    latencyTotal: number;
    latencyCount: number;
    fallbackCount: number;
  }>();

  for (const event of events) {
    const entry = grouped.get(event.sourceId) || {
      samples: 0,
      successes: 0,
      latencyTotal: 0,
      latencyCount: 0,
      fallbackCount: 0,
    };
    entry.samples += 1;
    if (event.succeeded) entry.successes += 1;
    if (typeof event.latencyMs === 'number' && Number.isFinite(event.latencyMs) && event.latencyMs >= 0) {
      entry.latencyTotal += event.latencyMs;
      entry.latencyCount += 1;
    }
    if (event.operation === 'fallback' || event.fallbackFrom) {
      entry.fallbackCount += 1;
    }
    grouped.set(event.sourceId, entry);
  }

  const sources: JevSourceCalibration[] = [...grouped.entries()]
    .map(([sourceId, stats]) => ({
      sourceId,
      samples: stats.samples,
      successRate: stats.samples > 0 ? Math.round((stats.successes / stats.samples) * 1000) / 10 : 0,
      averageLatencyMs: stats.latencyCount > 0 ? Math.round(stats.latencyTotal / stats.latencyCount) : 0,
      fallbackCount: stats.fallbackCount,
    }))
    .sort((left, right) => right.successRate - left.successRate || left.averageLatencyMs - right.averageLatencyMs);

  return {
    totalSamples: events.length,
    readyForAutonomyEvaluation: events.length >= minRequiredSamples,
    minRequiredSamples,
    sources,
  };
}
