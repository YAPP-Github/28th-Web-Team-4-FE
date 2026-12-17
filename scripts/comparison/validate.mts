import { deepStrictEqual } from 'node:assert';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { stageSchema, targetSchema, validate, summarize } from './results.mts';

const sha = z.string().regex(/^[a-f0-9]{40}$/);
const metadata = z.object({
  version: z.literal(1),
  target: targetSchema,
  stage: stageSchema,
  smoke: z.boolean(),
  appSha: sha,
  runnerSha: sha,
  runnerHash: z.string().length(64),
  fixtureHash: z.string().nullable(),
  releaseId: z
    .string()
    .regex(/^[a-f0-9]{40}-\d+-\d+$/)
    .optional(),
  runId: z.string().regex(/^\d+$/).optional(),
  runAttempt: z.string().regex(/^\d+$/).optional(),
  chromium: z.string(),
  os: z.string(),
  cpu: z.string(),
  node: z.string(),
  platform: z.string(),
  channelIds: z.array(z.string()),
  viewport: z.tuple([z.literal(1440), z.literal(960)]),
  throttling: z.unknown(),
  dirty: z.boolean(),
  workers: z.literal(1),
  retries: z.literal(0),
});

function load(directory: string) {
  const read = (name: string): unknown =>
    JSON.parse(readFileSync(join(directory, `${name}.json`), 'utf8'));
  const manifest = metadata.parse(read('manifest'));
  const { smoke, target, stage, appSha, channelIds, releaseId } = manifest;
  if (
    target === 'production' &&
    (!releaseId?.startsWith(`${appSha}-`) ||
      channelIds.length !== 3 ||
      new Set(channelIds).size !== 3 ||
      manifest.throttling !== null)
  ) {
    throw new Error('배포 버전 또는 운영 채널 불일치');
  }
  if (target === 'lab' && (!manifest.fixtureHash || !manifest.throttling || channelIds.length)) {
    throw new Error('Lab 측정 설정이 올바르지 않습니다.');
  }
  const samples = validate(read('raw'), target, smoke);
  const summary = summarize(samples);
  deepStrictEqual(summary, read('summary'), '원본과 요약 통계가 다릅니다.');
  const ms = (v: number | null) => (v === null ? '—' : v.toFixed(1));
  const lines = [
    `### ${target} · ${stage} · ${smoke ? 'Smoke' : '정식'} · ${samples.length}건 · \`${appSha.slice(0, 8)}\``,
    '',
    '| 조건 | 성공/전체 | 첫 반응 P90 (ms) | 라우트 P90 | 결과 P90 | API P90 | 시간 초과 | 추가 API / 전환 |',
    '|---|---:|---:|---:|---:|---:|---:|---:|',
    ...summary.map(
      (r) =>
        `| ${r.condition} | ${r.success}/${r.total} | ${ms(r.feedback.p90)} | ${ms(r.route.p90)} | ${ms(r.rendered.p90)} | ${ms(r.api.p90)} | ${r.timeouts} | ${r.duplicateApi} / ${r.duplicateRoutes} |`,
    ),
    '',
  ];
  process.stdout.write(`${lines.join('\n')}\n`);
  if (samples.some((row) => row.status !== 'success')) {
    process.exitCode = 1;
  }
  return { manifest, summary };
}

const paths = process.argv.slice(2);
const save = paths[0] === '--save-before';
if (paths.length === 0 || save) {
  if (save && paths.length !== 2) {
    throw new Error('--save-before 뒤에 기준값 폴더 하나를 지정하세요.');
  }
  const root = 'docs/performance/compare';
  const baselines = save
    ? [paths[1]]
    : ['lab', 'production'].map((target) => join(root, target, 'before'));
  for (const baseline of baselines) {
    const { manifest } = load(baseline);
    const dest = join(root, manifest.target, 'before');
    if (
      manifest.stage !== 'before' ||
      manifest.smoke ||
      manifest.dirty ||
      !manifest.runId ||
      !manifest.runAttempt ||
      process.exitCode ||
      (!save && baseline !== dest)
    ) {
      throw new Error('Actions에서 수집한 정식 기준값이 필요합니다.');
    }
    if (save) {
      mkdirSync(join(root, manifest.target), { recursive: true });
      mkdirSync(dest);
      for (const file of ['manifest.json', 'raw.json', 'summary.json']) {
        copyFileSync(join(baseline, file), join(dest, file));
      }
    }
  }
} else {
  const [before, after] = paths.map(load);
  if (after) {
    const a = before.manifest;
    const b = after.manifest;
    if (
      paths.length !== 2 ||
      a.stage !== 'before' ||
      b.stage === 'before' ||
      a.smoke ||
      b.smoke ||
      a.appSha === b.appSha
    ) {
      throw new Error('서로 다른 개선 전후 정식 측정이 필요합니다.');
    }
    for (const field of [
      'target',
      'runnerHash',
      'chromium',
      'platform',
      'node',
      'fixtureHash',
      'throttling',
      'channelIds',
      'viewport',
    ] as const) {
      deepStrictEqual(a[field], b[field], `측정 환경 불일치: ${field}`);
    }
    if (a.target === 'lab') {
      if (!a.runId || a.runId !== b.runId || a.runAttempt !== b.runAttempt) {
        throw new Error('동일 Actions 실행이 아닙니다.');
      }
      deepStrictEqual([a.cpu, a.os], [b.cpu, b.os]);
    }
    process.stdout.write(
      '### 조건별 P90 단축률\n\n| 조건 | 첫 반응 | 라우트 | 결과 |\n|---|---:|---:|---:|\n',
    );
    for (const row of before.summary) {
      const other = after.summary.find((r) => r.condition === row.condition);
      const ratios = (['feedback', 'route', 'rendered'] as const).map((metric) => {
        const base = row[metric].p90;
        const next = other?.[metric].p90;
        return base && next != null ? `${((1 - next / base) * 100).toFixed(1)}%` : '—';
      });
      process.stdout.write(`| ${row.condition} | ${ratios.join(' | ')} |\n`);
    }
  }
}
