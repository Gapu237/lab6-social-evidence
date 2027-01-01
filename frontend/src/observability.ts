import * as Sentry from '@sentry/react';
import { onCLS, onINP, onLCP, type Metric } from 'web-vitals';

const metricTargets = { LCP: 2500, INP: 200, CLS: 0.1 } as const;

export function trackCoreWebVitals(metric: Metric): void {
  const name = metric.name;
  if (name !== 'LCP' && name !== 'INP' && name !== 'CLS') return;
  const value = name === 'CLS' ? metric.value : Math.round(metric.value);
  const target = metricTargets[name];
  const rating = value <= target ? 'good' : 'needs-improvement';
  Sentry.captureMessage(`Core Web Vital: ${name}`, {
    level: 'info',
    tags: { web_vital: name, web_vital_rating: rating },
    extra: { value, unit: name === 'CLS' ? 'score' : 'millisecond', target },
  });
}

export function initializeObservability(configuredDsn: string | undefined = import.meta.env.VITE_SENTRY_DSN): void {
  const dsn = configuredDsn;
  if (!dsn) return;
  Sentry.init({
    dsn,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: 1.0,
    tracePropagationTargets: [
      /^https?:\/\/localhost(?::\d+)?$/,
      /^https?:\/\/127\.0\.0\.1(?::\d+)?$/,
      /^https?:\/\/api\.s3t-lab6\.uit\.edu\.vn(?::\d+)?$/,
    ],
  });
  onLCP(trackCoreWebVitals);
  onINP(trackCoreWebVitals);
  onCLS(trackCoreWebVitals);
}
