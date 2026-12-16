import { getSimulationBudgetBucket, getSimulationErrorCode } from './simulation-analytics';

describe('simulation analytics privacy buckets', () => {
  it.each([
    [0, 'zero'],
    [1, 'under_500k'],
    [499_999, 'under_500k'],
    [500_000, '500k_to_under_2m'],
    [1_999_999, '500k_to_under_2m'],
    [2_000_000, '2m_to_under_5m'],
    [4_999_999, '2m_to_under_5m'],
    [5_000_000, '5m_to_10m'],
    [10_000_000, '5m_to_10m'],
    [10_000_001, 'over_10m'],
    [-1, 'unknown'],
    [NaN, 'unknown'],
  ])('maps %s won to %s', (won, bucket) => {
    expect(getSimulationBudgetBucket(won)).toBe(bucket);
  });
  it('classifies errors without sending messages', () => {
    expect(getSimulationErrorCode(new TypeError('secret'))).toBe('network_error');
    expect(getSimulationErrorCode({ response: new Response(null, { status: 500 }) })).toBe(
      'server_error',
    );
    expect(getSimulationErrorCode(new Error('secret'))).toBe('unknown');
  });
});
