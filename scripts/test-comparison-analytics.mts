import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createMockApi, findPort } from './comparison/fixture.mts';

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
