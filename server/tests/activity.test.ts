import { describe, expect, it } from 'vitest';
import { ActivityLogService, InMemoryActivityLogRepository, type ActivityRecord } from '../src/services/activity/activity-log-service.js';

const record = (id: string, timestamp = new Date().toISOString()): ActivityRecord => ({
  timestamp,
  requestId: id,
  comparisonId: id,
  method: 'POST',
  endpoint: '/compare',
  status: 'succeeded',
  httpStatus: 201,
  durationMs: 1,
});

describe('activity logs', () => {
  it('stores nothing while disabled', () => {
    const service = new ActivityLogService(false, new InMemoryActivityLogRepository(10, 7));
    service.record(record('a'));
    expect(service.list({})).toEqual([]);
  });

  it('removes expired records before retaining the newest configured count', () => {
    const now = Date.parse('2026-08-21T12:00:00.000Z');
    const service = new ActivityLogService(true, new InMemoryActivityLogRepository(2, 7, () => now));
    service.record(record('expired', '2026-08-13T11:59:59.000Z'));
    service.record(record('middle', '2026-08-20T12:00:00.000Z'));
    service.record(record('oldest-retained', '2026-08-19T12:00:00.000Z'));
    service.record({ ...record('newest', '2026-08-21T11:00:00.000Z'), status: 'failed' });

    expect(service.list({}).map((item) => item.requestId)).toEqual(['newest', 'middle']);
    expect(service.list({ status: 'failed' })).toHaveLength(1);
  });

  it('prunes records that expire after they were stored', () => {
    let now = Date.parse('2026-08-21T12:00:00.000Z');
    const service = new ActivityLogService(true, new InMemoryActivityLogRepository(10, 7, () => now));
    service.record(record('a', new Date(now).toISOString()));
    now += 8 * 24 * 60 * 60 * 1000;
    expect(service.list({})).toEqual([]);
  });

  it('matches comparison IDs by case-insensitive partial value', () => {
    const service = new ActivityLogService(true, new InMemoryActivityLogRepository(10, 7));
    service.record({ ...record('request-a'), comparisonId: 'rg-Alpha-123' });
    service.record({ ...record('request-b'), comparisonId: 'rg-beta-456' });
    service.record({ ...record('request-c'), comparisonId: 'RG-ALPHA-789' });

    expect(service.list({ comparisonId: ' alpha ' }).map((item) => item.requestId)).toEqual(['request-c', 'request-a']);
    expect(service.list({ comparisonId: '456' }).map((item) => item.requestId)).toEqual(['request-b']);
    expect(service.list({ comparisonId: 'missing' })).toEqual([]);
  });
});
