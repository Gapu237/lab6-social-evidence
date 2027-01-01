import { describe, expect, it, vi } from 'vitest';
import type { Metric } from 'web-vitals';

const { captureMessage, init, browserTracingIntegration } = vi.hoisted(() => ({ captureMessage: vi.fn(), init: vi.fn(), browserTracingIntegration: vi.fn(() => ({ name: 'browser-tracing' })) }));
vi.mock('@sentry/react', () => ({ captureMessage, init, browserTracingIntegration }));
vi.mock('web-vitals', () => ({ onLCP: vi.fn(), onINP: vi.fn(), onCLS: vi.fn() }));

import { initializeObservability, trackCoreWebVitals } from './observability';

function metric(name: Metric['name'], value: number): Metric {
  return { name, value, rating: 'good', delta: value, id: `${name}-fixture`, navigationType: 'navigate', entries: [], attribution: {} } as Metric;
}

describe('Sentry Core Web Vitals reporting', () => {
  it('reports actual metric values with units and instructor targets', () => {
    trackCoreWebVitals(metric('LCP', 2433.7));
    trackCoreWebVitals(metric('INP', 180));
    trackCoreWebVitals(metric('CLS', 0.04));
    expect(captureMessage).toHaveBeenNthCalledWith(1, 'Core Web Vital: LCP', expect.objectContaining({ extra: { value: 2434, unit: 'millisecond', target: 2500 } }));
    expect(captureMessage).toHaveBeenNthCalledWith(2, 'Core Web Vital: INP', expect.objectContaining({ extra: { value: 180, unit: 'millisecond', target: 200 } }));
    expect(captureMessage).toHaveBeenNthCalledWith(3, 'Core Web Vital: CLS', expect.objectContaining({ extra: { value: 0.04, unit: 'score', target: 0.1 } }));
  });

  it('initializes tracing and restricts trace propagation to configured origins', () => {
    initializeObservability('https://public@example.ingest.sentry.io/1');
    expect(browserTracingIntegration).toHaveBeenCalledOnce();
    expect(init).toHaveBeenCalledWith(expect.objectContaining({ dsn: expect.any(String), tracesSampleRate: 1.0, tracePropagationTargets: expect.arrayContaining([expect.any(RegExp)]) }));
  });
});
