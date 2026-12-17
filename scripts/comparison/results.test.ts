import { once } from 'node:events';
import { createMockApi, onboardingId } from './fixture.mts';
import { matchesTarget, relativeTime } from './probe.mts';
import { pairs, retained, sampleId, stats, summarize, validate, type Sample } from './results.mts';

function samples(): Sample[] {
  return pairs('production', false).flatMap((group) =>
    (['first', 'revisit'] as const).map((visit) => ({
      ...group,
      visit,
      clickEpoch: 1000,
      apiStartMs: visit === 'first' ? 12 : null,
      apiEndMs: visit === 'first' ? 40 : null,
      status: 'success',
      feedbackMs: group.iteration,
      renderedMs: 100 + group.iteration,
      routeEnteredMs: 10,
      transitions: 1,
      feedbackKind: 'cards',
      failure: null,
      requests:
        visit === 'first'
          ? [
              {
                kind: 'api',
                resource: 'comparison',
                start: 12,
                response: 38,
                end: 40,
                status: 200,
                bytes: 100,
                failed: false,
                cached: false,
                prefetch: false,
                matchesTarget: true,
              },
            ]
          : [],
    })),
  );
}

it('Lab 360건과 전체 비교 전용 Production 120건을 생성한다', () => {
  expect(pairs('lab', false)).toHaveLength(180);
  expect(pairs('lab', true)).toHaveLength(6);
  expect(pairs('production', true)).toHaveLength(1);
  expect(pairs('production', false)).toHaveLength(60);
  expect(
    pairs('production', false).every((g) => g.entry === 'compare' && g.profile === 'normal'),
  ).toBe(true);
});

it('누락·중복, 잘못된 API 대상, 최초 방문 조회 누락을 거부한다', () => {
  const all = samples();
  expect(validate(all, 'production', false)).toHaveLength(120);
  expect(() => validate(all.slice(1), 'production', false)).toThrow(/누락/);
  expect(() => validate([...all, all[0]], 'production', false)).toThrow(/중복/);
  all[0].requests[0].matchesTarget = false;
  expect(() => validate(all, 'production', false)).toThrow(/비교 API/);
  all[0].requests = [];
  all[0].apiStartMs = null;
  all[0].apiEndMs = null;
  expect(() => validate(all, 'production', false)).toThrow(/비교 API/);
});

it('시간 초과는 분모에 유지하고 캐시 재방문의 API 시간은 null로 둔다', () => {
  const all = samples();
  all[0] = { ...all[0], status: 'timeout', failure: 'timeout', renderedMs: null };
  const [first, revisit] = summarize(all);
  expect(first).toMatchObject({ total: 60, success: 59, timeouts: 1, api: { p90: 28 } });
  expect(revisit.api).toEqual({ count: 0, p50: null, p90: null, p95: null, max: null });
  expect(stats(Array.from({ length: 30 }, (_, i) => i + 1))).toMatchObject({
    p50: 15,
    p90: 27,
    p95: 29,
  });
});

it('조건별 느린 결과 3건, 첫 반응 최댓값과 실패를 보존한다', () => {
  const all = samples();
  all[0].feedbackMs = 99;
  all[1].status = 'failed';
  const keep = retained(all);
  expect(keep.size).toBe(8);
  expect(keep.has(sampleId(all[0]))).toBe(true);
  expect(keep.has(sampleId(all[1]))).toBe(true);
  expect(keep.has(sampleId(all[2]))).toBe(false);
});

it('클릭 전 RSC와 병렬 요청을 음수 포함 동일한 시간축으로 변환한다', () => {
  expect(relativeTime(50, 100, 100, 50500)).toBeCloseTo(-500);
  expect(relativeTime(50, 100, 101, 50500)).toBeCloseTo(500);
});

it('채널 순서와 온보딩이 결과 URL 및 API 요청에서 일치해야 한다', () => {
  const ids = ['a', 'b', 'c'];
  const result = new URL('https://example.com/compare/result?channels=a%2Cb%2Cc');
  expect(matchesTarget(result, ids, null)).toBe(true);
  expect(matchesTarget(result, ids, onboardingId)).toBe(false);
  const api = new URL(
    `https://example.com/api?channelIds=a&channelIds=b&channelIds=c&onboardingId=${onboardingId}`,
  );
  expect(matchesTarget(api, ids, onboardingId)).toBe(true);
  expect(matchesTarget(api, ids.toReversed(), onboardingId)).toBe(false);
});

it('등록된 게스트 추천과 유효한 채널만 조회할 수 있다', async () => {
  const server = createMockApi().listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('모의 서버 시작 실패');
    }
    const get = (path: string) => fetch(`http://127.0.0.1:${address.port}/api/v1/${path}`);
    expect((await get('recommendations')).status).toBe(400);
    expect((await get('recommendations?onboardingId=other')).status).toBe(404);
    expect((await get(`recommendations?onboardingId=${onboardingId}`)).status).toBe(200);
    const comparison = 'channel-comparisons?channelIds=sample-0&channelIds=';
    expect((await get(`${comparison}sample-0`)).status).toBe(400);
    expect((await get(`${comparison}other`)).status).toBe(404);
    expect((await get(`${comparison}sample-1&onboardingId=other`)).status).toBe(404);
    expect((await get(`${comparison}sample-1`)).status).toBe(200);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
