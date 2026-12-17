import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus, release } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { z } from 'zod';
import { startLab } from './lab.mts';
import { measure, productionChoices, productionOrigin } from './measure.mts';
import { slow4g } from './probe.mts';
import { profiles, stageSchema, targetSchema, summarize, validate } from './results.mts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    smoke: { type: 'boolean', default: false },
    app: { type: 'string', default: '.' },
    out: { type: 'string' },
    stage: { type: 'string' },
    sha: { type: 'string' },
  },
});
const [targetArg, mode] = positionals;
const target = targetSchema.parse(targetArg);
const stage = stageSchema.parse(values.stage ?? mode);
if ((mode !== 'before' && mode !== 'after') || (stage === 'before') !== (mode === 'before')) {
  throw new Error('실행 모드와 단계 불일치');
}
const smoke = values.smoke;
const root = resolve(values.app);
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const digest = (files: string[]) => {
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(readFileSync(file));
  }
  return hash.digest('hex');
};
const directory = resolve(values.out ?? `comparison-results/${target}-${stage}-${Date.now()}`);
await mkdir(resolve(directory, '..'), { recursive: true });
await mkdir(directory);
for (const path of ['screenshots', 'traces']) {
  await mkdir(join(directory, path));
}
process.stdout.write(`결과: ${directory}\n`);
const save = (name: string, data: unknown) =>
  writeFile(join(directory, `${name}.json`), `${JSON.stringify(data, null, 2)}\n`);
const production = target === 'production';
const baseline = 'docs/performance/compare/production/before/manifest.json';
const idsSchema = z.object({ channelIds: z.array(z.string()).length(3) });
let ids: string[] = [];
if (production && existsSync(baseline)) {
  ids = idsSchema.parse(JSON.parse(readFileSync(baseline, 'utf8'))).channelIds;
}
if (production && !smoke && mode === 'after' && !ids.length) {
  throw new Error('Production Before의 manifest.json이 필요합니다.');
}
const expectedSha = values.sha
  ? z
      .string()
      .regex(/^[0-9a-f]{40}$/)
      .parse(values.sha)
  : undefined;
const sha = git(root, 'rev-parse', 'HEAD');
if (!production && expectedSha && expectedSha !== sha) {
  throw new Error('Lab checkout SHA 불일치');
}
const manifest = {
  version: 1,
  target,
  stage,
  smoke,
  startedAt: new Date().toISOString(),
  appSha: production ? null : sha,
  dirty: !!git(root, 'status', '--porcelain'),
  runnerSha: git('.', 'rev-parse', 'HEAD'),
  runnerHash: digest(
    readdirSync(import.meta.dirname)
      .filter((f) => f.endsWith('.mts'))
      .sort()
      .map((f) => join(import.meta.dirname, f)),
  ),
  fixtureHash: production ? null : digest([join(import.meta.dirname, 'fixture.mts')]),
  lockHash: production ? null : digest([join(root, 'pnpm-lock.yaml')]),
  runId: process.env.GITHUB_RUN_ID,
  runAttempt: process.env.GITHUB_RUN_ATTEMPT,
  node: process.version,
  platform: process.platform,
  os: release(),
  arch: process.arch,
  cpu: cpus()[0]?.model,
  viewport: [1440, 960],
  workers: 1,
  retries: 0,
  throttling: production ? null : { slow4g, cpu: 4, delayMs: profiles },
};
const controller = new AbortController();
const { signal } = controller;
for (const event of ['SIGINT', 'SIGTERM'] as const) {
  process.once(event, () => controller.abort());
}
await save('manifest', manifest);
const lab = production ? undefined : await startLab(root, signal);
try {
  const browser = await chromium.launch({ headless: true });
  signal.addEventListener(
    'abort',
    () => {
      void browser.close();
    },
    { once: true },
  );
  try {
    const choices = production ? await productionChoices(ids) : [];
    const { samples, release: releaseId } = await measure(browser, {
      target,
      stage,
      smoke,
      directory,
      origin: lab?.origin ?? productionOrigin,
      signal,
      expectedSha,
      choices,
      setDelay: lab?.setDelay,
    });
    await save('manifest', {
      ...manifest,
      finishedAt: new Date().toISOString(),
      chromium: browser.version(),
      appSha: releaseId?.split('-')[0] ?? sha,
      releaseId,
      channelIds: choices.map((c) => c.id),
    });
    await save('raw', samples);
    await save('summary', summarize(validate(samples, target, smoke)));
    if (samples.some((s) => s.status !== 'success')) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
} finally {
  lab?.close();
}
