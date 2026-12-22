import { once } from 'node:events';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';

export const onboardingId = 'comparison-guest';
export const channels = ['네이버', '카카오', '메타', '유튜브', '구글'].map((name, i) => ({
  id: `sample-${i}`,
  name,
  primaryCategory: 'OTHERS',
  iconUrl: null,
  description: `${name} 소개`,
}));
const items = channels.map(({ id, name }, i) => ({
  channelId: id,
  channelName: name,
  iconUrl: null,
  matchRate: 90 - i,
  wordmarkUrl: null,
  recommendationReason: '추천 이유',
  primaryTarget: '직장인',
  cpcWon: 300,
  pricingModel: 'CPC',
  minBudgetWon: 300000,
  cpmWon: 5000,
  estImpressions: { min: 12000, max: 15000 },
  estClicks: { min: 100, max: 450 },
  audienceSummary: '직장인',
  adFormats: ['배너'],
  targetingMethods: ['관심사'],
  advantages: ['도달률'],
  tags: ['인지도'],
  isExecutable: true,
  shortfallWon: null,
}));

// 추천 결과 서버 prefetch와 브라우저의 BFF 요청이 같은 모의 데이터를 사용한다.
export function createMockApi(delayMs = () => 0) {
  return createHttpServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const ok = (data: unknown) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, data, error: null, code: null }));
    };
    function fail(status: number, code: string) {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: false,
          data: null,
          code,
          error: { code, message: 'fixture error' },
        }),
      );
    }
    if (req.method !== 'GET') {
      return fail(405, 'METHOD');
    }
    const id = url.searchParams.get('onboardingId');
    switch (url.pathname) {
      case '/api/v1/channels':
        return ok({
          content: channels,
          number: 0,
          size: 12,
          totalElements: channels.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      case '/api/v1/recommendations':
        if (!id) {
          return fail(400, 'C-001');
        }
        return id === onboardingId ? ok(items) : fail(404, 'ONB-007');
      case '/api/v1/recommendations/saved-sample':
        return ok(items);
      case '/api/v1/channel-comparisons': {
        if (id !== null && id !== onboardingId) {
          return fail(404, 'ONB-007');
        }
        const ids = url.searchParams.getAll('channelIds');
        if (ids.length < 2 || ids.length > 3 || new Set(ids).size !== ids.length) {
          return fail(400, 'C-001');
        }
        const selected = ids.map((key) => items.find((item) => item.channelId === key));
        if (selected.includes(undefined)) {
          return fail(404, 'CH-001');
        }
        const timer = setTimeout(() => ok({ items: selected }), delayMs());
        res.once('close', () => clearTimeout(timer));
        return;
      }
      default:
        res.writeHead(404).end();
    }
  });
}

export async function findPort() {
  for (let port = 3000; port <= 3004; port++) {
    let available = true;
    // macOS에서는 wildcard 바인딩이 성공해도 localhost의 IPv6 주소가 이미 점유됐을 수 있다.
    for (const host of ['127.0.0.1', '::1', undefined]) {
      const probe = createServer();
      try {
        probe.listen(port, host);
        await once(probe, 'listening');
        await new Promise<void>((resolve, reject) =>
          probe.close((error) => (error ? reject(error) : resolve())),
        );
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'EADDRINUSE') {
          available = false;
          break;
        }
        if (
          host === '::1' &&
          error instanceof Error &&
          'code' in error &&
          (error.code === 'EADDRNOTAVAIL' || error.code === 'EAFNOSUPPORT')
        ) {
          continue;
        }
        throw error;
      }
    }
    if (available) {
      return port;
    }
  }
  throw new Error('3000~3004 포트가 모두 사용 중입니다.');
}
