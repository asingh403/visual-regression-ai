import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';
import { ScoringService } from '../src/services/scoring/scoring-service.js';
const config = loadConfig({ NODE_ENV: 'test', ENABLE_TEXT_MODE: 'false', ENABLE_HYBRID_MODE: 'false', OVERALL_PASS_THRESHOLD: '90' });
describe('scoring service', () => { it('applies configured severity penalties to visible component scores', () => { const result = new ScoringService(config).score([{ category: 'layout', severity: 'high', description: 'x', confidence: 1 }], 98, 92); expect(result).toMatchObject({ overall: 85, status: 'failed', severitySummary: { high: 1 } }); }); });
