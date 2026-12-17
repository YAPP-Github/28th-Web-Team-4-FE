import { describe, expect, it } from 'vitest';
import { getAnalyticsBudgetBucket, getAnalyticsErrorCode } from './classification';

describe('getAnalyticsBudgetBucket', () => {
  it.each([
    [-Infinity, 'unknown'],
    [Infinity, 'unknown'],
    [NaN, 'unknown'],
    [-1, 'unknown'],
    [0, 'zero'],
    [1, 'under_500k'],
    [499_999, 'under_500k'],
    [500_000, '500k_to_under_2m'],
    [500_001, '500k_to_under_2m'],
    [1_999_999, '500k_to_under_2m'],
    [2_000_000, '2m_to_under_5m'],
    [2_000_001, '2m_to_under_5m'],
    [4_999_999, '2m_to_under_5m'],
    [5_000_000, '5m_to_10m'],
    [5_000_001, '5m_to_10m'],
    [9_999_999, '5m_to_10m'],
    [10_000_000, '5m_to_10m'],
    [10_000_001, 'over_10m'],
  ])('%s원을 %s 구간으로 변환한다', (won, expected) => {
    expect(getAnalyticsBudgetBucket(won)).toBe(expected);
  });
});

describe('getAnalyticsErrorCode', () => {
  it.each([
    [200, 'unknown'],
    [302, 'unknown'],
    [400, 'validation_error'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'validation_error'],
    [422, 'validation_error'],
    [429, 'rate_limited'],
    [499, 'validation_error'],
    [500, 'server_error'],
    [502, 'server_error'],
    [503, 'server_error'],
    [599, 'server_error'],
  ])('직접 전달하거나 cause로 감싼 HTTP %i 응답을 %s로 분류한다', (status, expected) => {
    const response = new Response('private@example.com', { status });
    expect(getAnalyticsErrorCode({ response })).toBe(expected);
    expect(getAnalyticsErrorCode(new Error('오류 원문', { cause: { response } }))).toBe(expected);
    expect(response.bodyUsed).toBe(false);
  });

  it('cause에 담긴 응답을 우선하고 응답이 없으면 직접 전달된 응답을 사용한다', () => {
    const response = new Response(null, { status: 403 });
    const cause = { response: new Response(null, { status: 401 }) };
    expect(getAnalyticsErrorCode(Object.assign(new Error('', { cause }), { response }))).toBe(
      'unauthorized',
    );
    expect(getAnalyticsErrorCode(Object.assign(new Error('', { cause: {} }), { response }))).toBe(
      'forbidden',
    );
  });

  it.each([
    [new DOMException('지연', 'TimeoutError'), 'timeout'],
    [new DOMException('취소', 'AbortError'), 'unknown'],
    [new TypeError('네트워크 오류 원문'), 'network_error'],
    [new Error('오류 403'), 'unknown'],
    [{ response: { status: 401 } }, 'unknown'],
    [{ error: { code: 'ONB-007', message: '민감한 서비스명' } }, 'unknown'],
    ['TimeoutError', 'unknown'],
    [undefined, 'unknown'],
    [null, 'unknown'],
  ])('응답 없는 오류 %s를 %s로 분류한다', (error, expected) => {
    expect(getAnalyticsErrorCode(error)).toBe(expected);
  });
});
