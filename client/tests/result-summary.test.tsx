// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResultSummary } from '../src/components/result-summary';
import { ProviderIcon, providerIconKind } from '../src/components/provider-icon';
import { downloadReport } from '../src/services/api';
import type { ComparisonResult, ModeConfig } from '../src/types/api';

vi.mock('../src/services/api', () => ({ downloadReport: vi.fn() }));

const config: ModeConfig = {
  workflows: { currentSprint: true, regression: true },
  regressionModes: { pixel: true, text: true, hybrid: true },
  reportFormats: { html: true, pdf: true, json: true },
  themeModes: ['light', 'dark', 'system'],
  defaultTheme: 'system',
  maximumFileSizeBytes: 1000,
  allowedImageMimeTypes: ['image/png'],
  thresholds: { pixelPass: 98, textPass: 95, overallPass: 90 },
  activityLog: { enabled: true, maxRecords: 10, retentionDays: 7 },
  visionProvider: { provider: 'gemini', model: 'gemini-configured-model' },
  comparisonRequestTimeoutMs: 100_000,
};

const pixelResult: ComparisonResult = {
  comparisonId: 'rg-pixel',
  workflow: 'regression',
  subMode: 'pixel',
  status: 'failed',
  score: { pixelSimilarity: 90 },
  findings: [{ severity: 'high', category: 'layout', description: 'Button moved' }],
  pixelDiff: { mismatchPercentage: 10, diffImageUrl: '/diff.png' },
  providerMetadata: {
    visionRequestedProvider: 'gemini',
    visionUsedProvider: 'openai',
    visionFallbackUsed: true,
    visionModel: 'must-not-render',
  },
  thresholds: { pixelPass: 98 },
  createdAt: '2026-08-21T00:00:00.000Z',
};

describe('ResultSummary', () => {
  beforeEach(() => vi.mocked(downloadReport).mockReset());
  afterEach(() => cleanup());

  it('uses the approved OpenAI and Gemini brand assets', () => {
    render(<div><ProviderIcon provider="openai" /><ProviderIcon provider="gemini" /></div>);

    expect(screen.getByRole('img', { name: 'OpenAI provider' }).getAttribute('src')).toBe('https://upload.wikimedia.org/wikipedia/commons/a/a0/OpenAI_wordmark_2017.svg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=original');
    expect(screen.getByRole('img', { name: 'Google Gemini' }).getAttribute('src')).toBe('https://www.gstatic.com/lamda/images/gemini_sparkle_aurora_33f86dc0c0257da337c63.svg');
  });

  it('renders normalized Pixel metadata and deterministic provenance without LLM branding', () => {
    render(<ResultSummary result={pixelResult} config={config} />);

    expect(screen.getByText('Engine: Resemble.js')).toBeTruthy();
    expect(screen.getByText('Pixel Similarity')).toBeTruthy();
    expect(screen.getByText('Button moved')).toBeTruthy();
    expect(screen.getByText('Pixel Pass')).toBeTruthy();
    expect(screen.getByText('2026-08-21T00:00:00.000Z')).toBeTruthy();
    expect(screen.queryByText('OpenAI')).toBeNull();
    expect(screen.queryByText('Gemini')).toBeNull();
    expect(screen.queryByText('must-not-render')).toBeNull();
  });

  it('renders the actual Text provider/model and fallback origin from response metadata', () => {
    const textResult: ComparisonResult = {
      comparisonId: 'rg-text',
      workflow: 'regression',
      subMode: 'text',
      status: 'passed',
      score: { textSimilarity: 97.25 },
      findings: [],
      providerMetadata: {
        visionRequestedProvider: 'gemini',
        visionUsedProvider: 'openai',
        visionFallbackUsed: true,
        visionModel: 'runtime-model-42',
      },
      thresholds: { textPass: 95 },
      createdAt: '2026-08-21T01:00:00.000Z',
    };
    render(<ResultSummary result={textResult} config={config} />);

    expect(screen.getByRole('img', { name: 'OpenAI provider' }).getAttribute('data-provider-icon')).toBe('openai');
    expect(screen.getByText('Powered by')).toBeTruthy();
    expect(screen.getByText('runtime-model-42')).toBeTruthy();
    expect(screen.queryByText('OpenAI')).toBeNull();
    expect(screen.getByText('Fallback').getAttribute('aria-label')).toBe('Fallback from Gemini');
    expect(screen.queryByText('Analysis source')).toBeNull();
    expect(providerIconKind('gemini')).toBe('gemini');
    expect(screen.queryByText('Engine: Resemble.js')).toBeNull();
  });

  it('separates Hybrid evidence, identifies finding sources, and uses a generic provider icon', () => {
    const hybridResult: ComparisonResult = {
      comparisonId: 'rg-hybrid',
      workflow: 'regression',
      subMode: 'hybrid',
      status: 'failed',
      score: { overall: 82, pixelSimilarity: 91, textSimilarity: 88 },
      findings: [{ severity: 'medium', category: 'content', source: 'vision', description: 'Text differs' }],
      pixelDiff: { mismatchPercentage: 9, similarityPercentage: 91, changedPixelCount: 120, diffImageUrl: '/hybrid-diff.png' },
      providerMetadata: {
        visionRequestedProvider: 'acme-vision',
        visionUsedProvider: 'acme-vision',
        visionFallbackUsed: false,
        visionModel: 'model-from-api',
      },
      thresholds: { overallPass: 90 },
      createdAt: '2026-08-21T02:00:00.000Z',
    };
    render(<ResultSummary result={hybridResult} config={config} />);

    expect(screen.getByRole('heading', { name: 'Pixel Evidence' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'AI Analysis' })).toBeTruthy();
    expect(screen.getByText('Engine: Resemble.js')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Acme Vision provider' }).getAttribute('data-provider-icon')).toBe('generic');
    expect(screen.getByText('model-from-api')).toBeTruthy();
    expect(screen.getAllByText('AI Analysis').length).toBeGreaterThan(1);
    expect(screen.getByRole('heading', { name: 'Overall score' })).toBeTruthy();
  });

  it('renders safe empty states when optional result details are absent', () => {
    const incompleteResult: ComparisonResult = {
      comparisonId: 'rg-incomplete',
      workflow: 'current-sprint',
      status: 'passed',
      score: {},
      thresholds: {},
      createdAt: '2026-08-21T03:00:00.000Z',
    };
    render(<ResultSummary result={incompleteResult} config={config} />);

    expect(screen.getByText('Provider details unavailable.')).toBeTruthy();
    expect(screen.getByText('No scores returned.')).toBeTruthy();
    expect(screen.getByText('No findings returned.')).toBeTruthy();
    expect(screen.getByText('No thresholds returned.')).toBeTruthy();
  });

  it('keeps report actions composed within the persistent comparison result', () => {
    render(<ResultSummary result={pixelResult} config={config} />);
    expect(screen.getByRole('heading', { name: 'Comparison result' })).toBeTruthy();
    expect(screen.getByText('rg-pixel')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeTruthy();
  });
});
