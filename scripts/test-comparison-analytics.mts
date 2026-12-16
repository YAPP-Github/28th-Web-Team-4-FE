import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer as createHttpServer } from 'node:http';

const channels = ['네이버', '카카오', '메타', '유튜브', '구글'].map((name, i) => ({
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
function createMockApi() {
  return createHttpServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const ok = (data: unknown) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, data, error: null, code: null }));
    };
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
      case '/api/v1/recommendations/saved-sample':
        return ok(items);
      case '/api/v1/channel-comparisons':
        return ok({
          items: items.filter((item) =>
            url.searchParams.getAll('channelIds').includes(item.channelId),
          ),
        });
      default:
        res.writeHead(404).end();
    }
  });
}

async function findPort() {
  for (let port = 3000; port <= 3004; port++) {
    const probe = createServer();
    try {
      probe.listen(port);
      await once(probe, 'listening');
      probe.close();
      return port;
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EADDRINUSE')) {
        throw error;
      }
    }
  }
  throw new Error('3000~3004 포트가 모두 사용 중입니다.');
}

execFileSync('doppler', ['setup', '--project', 'frontend', '--config', 'dev', '--no-interactive'], {
  stdio: 'inherit',
});
const port = await findPort();
const origin = `http://localhost:${port}`;
const api = createMockApi().listen(0, '127.0.0.1');
await once(api, 'listening');
const address = api.address();
if (!address || typeof address === 'string') {
  throw new Error('모의 API 서버를 시작할 수 없습니다.');
}
const overrides = {
  NEXT_PUBLIC_API_BASE_URL: `http://127.0.0.1:${address.port}`,
  NEXT_PUBLIC_MSW_ENABLED: 'false',
  NEXT_PUBLIC_COMPARISON_E2E: 'true',
  NEXT_PUBLIC_GA_MEASUREMENT_ID: '',
};
const app = spawn(
  'doppler',
  [
    'run',
    `--preserve-env=${Object.keys(overrides).join(',')}`,
    '--',
    'node',
    '--run',
    'dev',
    '--',
    '--port',
    String(port),
  ],
  {
    detached: true,
    env: { ...process.env, ...overrides },
    stdio: 'inherit',
  },
);
const stop = () => {
  if (app.pid && app.exitCode === null && app.signalCode === null) {
    process.kill(-app.pid, 'SIGTERM');
  }
  api.close();
  api.closeAllConnections();
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
try {
  const deadline = Date.now() + 90_000;
  while (true) {
    if (app.exitCode !== null || Date.now() > deadline) {
      throw new Error('개발 서버를 시작할 수 없습니다.');
    }
    const response = await fetch(`${origin}/compare`).catch(() => undefined);
    if (response?.ok) {
      break;
    }
    if (response) {
      throw new Error(`비교 화면 응답 오류 ${response.status}`);
    }
    await delay(500);
  }
  const tests = spawn(
    'playwright',
    [
      'test',
      'tests/comparison-analytics.spec.ts',
      '--workers=1',
      '--reporter=line',
      ...process.argv.slice(2),
    ],
    {
      env: { ...process.env, COMPARISON_TEST_ORIGIN: origin },
      stdio: 'inherit',
    },
  );
  const [code] = await once(tests, 'exit');
  process.exitCode = code ?? 1;
} finally {
  stop();
}
