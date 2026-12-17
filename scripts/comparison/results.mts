import { z } from 'zod';

export const targetSchema = z.enum(['lab', 'production']);
export const stageSchema = z.enum(['before', 'feedback', 'skeleton', 'route_prefetch', 'after']);
export type Target = z.infer<typeof targetSchema>;
export const profiles = { normal: 100, 'slow-4g': 500, stress: 2000 };
const visits = ['first', 'revisit'] as const;
const groupSchema = z.object({
  entry: z.enum(['compare', 'recommend']),
  profile: z.enum(['normal', 'slow-4g', 'stress']),
  iteration: z.number().int().positive(),
});
export type Group = z.infer<typeof groupSchema>;
export function pairs(target: Target, smoke: boolean): Group[] {
  const count = target === 'lab' ? 30 : 60;
  const groups: Group[] = [];
  for (let iteration = 1; iteration <= (smoke ? 1 : count); iteration++) {
    for (const entry of ['compare', 'recommend'] as const) {
      for (const profile of ['normal', 'slow-4g', 'stress'] as const) {
        if (target === 'production' && (entry !== 'compare' || profile !== 'normal')) {
          continue;
        }
        groups.push({ entry, profile, iteration });
      }
    }
  }
  return groups;
}

const nullable = z.number().nullable();
const sampleSchema = groupSchema
  .extend({
    visit: z.enum(visits),
    status: z.enum(['success', 'failed', 'timeout', 'setup_failed']),
    failure: z.string().nullable(),
    transitions: z.number().int(),
    feedbackKind: z.string().nullable(),
    clickEpoch: nullable,
    apiStartMs: nullable,
    apiEndMs: nullable,
    feedbackMs: nullable,
    routeEnteredMs: nullable,
    renderedMs: nullable,
    requests: z.array(
      z
        .object({
          kind: z.enum(['api', 'js', 'rsc']),
          resource: z.string(),
          start: z.number(),
          response: nullable,
          end: nullable,
          status: nullable,
          bytes: z.number(),
          failed: z.boolean(),
          cached: z.boolean(),
          prefetch: z.boolean(),
          matchesTarget: z.boolean(),
        })
        .strict(),
    ),
  })
  .strict();
export type Sample = z.infer<typeof sampleSchema>;
export function apiTiming(requests: Sample['requests']) {
  const first = requests.find((request) => request.kind === 'api');
  return { apiStartMs: first?.start ?? null, apiEndMs: first?.end ?? null };
}

const key = (row: Group & { visit: Sample['visit'] }) =>
  [row.entry, row.profile, row.visit].join('/');
export const sampleId = (row: Group & { visit: Sample['visit'] }) =>
  `${key(row).replaceAll('/', '-')}-${row.iteration}`;

export function validate(raw: unknown, target: Target, smoke: boolean) {
  const samples = sampleSchema.array().parse(raw);
  const expected = new Set(
    pairs(target, smoke).flatMap((pair) => visits.map((visit) => sampleId({ ...pair, visit }))),
  );
  for (const row of samples) {
    if (!expected.delete(sampleId(row))) {
      throw new Error('조건 누락 또는 중복 표본');
    }
    const { apiStartMs, apiEndMs } = apiTiming(row.requests);
    if (row.apiStartMs !== apiStartMs || row.apiEndMs !== apiEndMs) {
      throw new Error('비교 API 타임라인 불일치');
    }
    if (row.status === 'success') {
      const { feedbackMs, routeEnteredMs, renderedMs } = row;
      if (
        row.failure !== null ||
        !row.clickEpoch ||
        !row.feedbackKind ||
        feedbackMs === null ||
        routeEnteredMs === null ||
        renderedMs === null ||
        feedbackMs < 0 ||
        routeEnteredMs < 0 ||
        renderedMs < Math.max(feedbackMs, routeEnteredMs) ||
        row.transitions < 1
      ) {
        throw new Error('성공 표본의 시간 또는 라우트 누락');
      }
      const api = row.requests.filter((r) => r.kind === 'api');
      if (
        api.some((r) => !r.matchesTarget) ||
        (row.visit === 'first' && !api.some((r) => r.status === 200 && r.end !== null && !r.failed))
      ) {
        throw new Error('비교 API 대상 또는 완료 기록 불일치');
      }
    } else if (!row.failure) {
      throw new Error('실패 원인 누락');
    }
  }
  if (expected.size) {
    throw new Error(`표본 ${expected.size}건 누락`);
  }
  return samples;
}

export function stats(values: (number | null)[]) {
  const sorted = values.filter((v) => v !== null).sort((a, b) => a - b);
  const at = (p: number) => sorted[Math.ceil(p * sorted.length) - 1] ?? null;
  return { count: sorted.length, p50: at(0.5), p90: at(0.9), p95: at(0.95), max: at(1) };
}

export function summarize(samples: Sample[]) {
  return Object.entries(Object.groupBy(samples, key)).map(([condition, group]) => {
    const all = group ?? [];
    const success = all.filter((row) => row.status === 'success');
    const calls = all.map((row) => row.requests.filter((r) => r.kind === 'api'));
    return {
      condition,
      total: all.length,
      success: success.length,
      failures: all.length - success.length,
      timeouts: all.filter((row) => row.status === 'timeout').length,
      successRate: success.length / all.length,
      failureRate: 1 - success.length / all.length,
      apiCount: calls.flat().length,
      duplicateApi: calls.reduce((n, api) => n + Math.max(api.length - 1, 0), 0),
      duplicateRoutes: all.reduce((n, row) => n + Math.max(0, row.transitions - 1), 0),
      feedback: stats(success.map((s) => s.feedbackMs)),
      route: stats(success.map((s) => s.routeEnteredMs)),
      rendered: stats(success.map((s) => s.renderedMs)),
      api: stats(
        success.map((row) => {
          const req = row.requests.find((r) => r.kind === 'api' && r.status === 200 && !r.failed);
          return !req || req.end === null ? null : req.end - req.start;
        }),
      ),
    };
  });
}

// 조건당 완료 시간 상위 3개와 첫 피드백 상위 1개, 모든 실패를 보존한다.
export function retained(samples: Sample[]) {
  const result = new Set(samples.filter((row) => row.status !== 'success').map(sampleId));
  for (const group of Object.values(Object.groupBy(samples, key))) {
    const success = (group ?? []).filter((row) => row.status === 'success');
    for (const [metric, count] of [
      ['renderedMs', 3],
      ['feedbackMs', 1],
    ] as const) {
      for (const row of success
        .toSorted((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0))
        .slice(0, count)) {
        result.add(sampleId(row));
      }
    }
  }
  return result;
}
