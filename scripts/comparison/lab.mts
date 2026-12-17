import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { cp, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createMockApi, findPort } from './fixture.mts';

export async function startLab(root: string, signal: AbortSignal) {
  // 측정 전용 빌드를 지원하지 않는 과거 커밋의 운영 SDK 실행을 막는다.
  const config = await readFile(resolve(root, 'next.config.ts'), 'utf8');
  if (!config.includes('NEXT_PUBLIC_COMPARISON_PERF')) {
    throw new Error('성능 측정을 지원하는 커밋을 지정하세요.');
  }
  let latency = 0;
  const port = await findPort();
  const origin = `http://127.0.0.1:${port}`;
  const api = createMockApi(() => latency).listen(0, '127.0.0.1');
  await once(api, 'listening');
  let child: ChildProcess | undefined;
  function close() {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        /* already exited */
      }
    }
    api.close();
    api.closeAllConnections();
  }
  signal.addEventListener('abort', close, { once: true });
  try {
    const address = api.address();
    if (!address || typeof address === 'string') {
      throw new Error('모의 서버 시작 실패');
    }
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: 'production',
      NEXT_TELEMETRY_DISABLED: '1',
      NEXT_PUBLIC_API_BASE_URL: `http://127.0.0.1:${address.port}`,
      NEXT_PUBLIC_COMPARISON_PERF: 'true',
      NEXT_PUBLIC_MSW_ENABLED: 'false',
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: '',
      NEXT_PUBLIC_GA_MEASUREMENT_ID: '',
      ASSET_PREFIX: '',
      SENTRY_AUTH_TOKEN: '',
      OBSERVABILITY_METRICS_ENABLED: 'false',
    };
    signal.throwIfAborted();
    child = spawn(process.execPath, ['--run', 'build'], {
      cwd: root,
      detached: true,
      env,
      stdio: 'inherit',
    });
    const [code] = await once(child, 'exit');
    if (code !== 0) {
      throw new Error('성능 측정용 빌드 실패');
    }
    const standalone = resolve(root, '.next/standalone');
    for (const folder of ['public', '.next/static']) {
      await cp(resolve(root, folder), resolve(standalone, folder), { recursive: true });
    }
    signal.throwIfAborted();
    child = spawn(process.execPath, ['server.js'], {
      cwd: standalone,
      detached: true,
      stdio: 'inherit',
      env: { ...env, PORT: String(port), HOSTNAME: '127.0.0.1' },
    });
    for (let i = 0; i < 90; i++) {
      signal.throwIfAborted();
      if (child.exitCode !== null) {
        break;
      }
      const response = await fetch(`${origin}/compare`, {
        signal: AbortSignal.timeout(3000),
      }).catch(() => null);
      if (response?.ok) {
        await response.body?.cancel();
        return {
          origin,
          close,
          setDelay: (ms: number) => {
            latency = ms;
          },
        };
      }
      await delay(500);
    }
    throw new Error('standalone 서버를 시작할 수 없습니다.');
  } catch (error) {
    close();
    throw error;
  }
}
