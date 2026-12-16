import { describe, expect, it } from 'vitest';
import { getSaveAnalyticsErrorCode, getSaveBudgetBucket } from './save-error';

describe('save analytics classification', () => {
  it.each([
    [0, 'zero'],
    [499_999, 'under_500k'],
    [500_000, '500k_to_under_2m'],
    [2_000_000, '2m_to_under_5m'],
    [5_000_000, '5m_to_10m'],
    [10_000_000, '5m_to_10m'],
    [10_000_001, 'over_10m'],
    [-1, 'unknown'],
  ])('buckets %s without exposing the raw amount', (amount, expected) => {
    expect(getSaveBudgetBucket(amount)).toBe(expected);
  });
  it('returns only allowlisted error classifications', () => {
    expect(getSaveAnalyticsErrorCode(new TypeError('private message'))).toBe('network_error');
    expect(getSaveAnalyticsErrorCode({ response: new Response(null, { status: 401 }) })).toBe(
      'unauthorized',
    );
    expect(getSaveAnalyticsErrorCode({ error: { code: 'private' } })).toBe('unknown');
  });
});
