import { appendFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { errors, type Browser, type Page } from 'playwright';
import { z } from 'zod';
import { onboardingId } from './fixture.mts';
import {
  compareButton,
  entryPaths,
  labChoices,
  selectChannels,
  type Choice,
} from './selection.mts';
import { installProbe, matchesTarget, observeNetwork, readProbe, throttle } from './probe.mts';
import {
  apiTiming,
  profiles,
  pairs,
  retained,
  sampleId,
  type Sample,
  type Target,
} from './results.mts';

export const productionOrigin = 'https://chaeso-zip.com';
const channelResponse = z.object({
  data: z.object({ content: z.array(z.object({ id: z.string(), name: z.string() })) }),
});
export async function productionChoices(ids: string[]): Promise<Choice[]> {
  const response = await fetch(`${productionOrigin}/api/backend/api/v1/channels?page=0&size=12`, {
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`운영 채널 목록 조회 오류 ${response.status}`);
  }
  const choices = channelResponse.parse(await response.json()).data.content;
  const selected = ids.length
    ? ids.map((id) => choices.find((c) => c.id === id))
    : choices.slice(0, 3);
  const available = selected.filter((c) => c !== undefined);
  if (available.length !== 3 || new Set(available.map((c) => c.id)).size !== 3) {
    throw new Error('기준 채널 3개를 확인할 수 없습니다.');
  }
  return available;
}

function releaseFromAssets(urls: string[]) {
  const releases = new Set(
    urls.flatMap((url) => /\/([a-f0-9]{40}-\d+-\d+)\/_next\/static\//.exec(url)?.[1] ?? []),
  );
  if (releases.size !== 1) {
    throw new Error('배포 버전을 식별할 수 없습니다.');
  }
  return [...releases][0];
}

async function releaseOf(page: Page) {
  const urls = await page.evaluate(() => Array.from(document.scripts, (s) => s.src));
  return releaseFromAssets(urls);
}

type Options = {
  target: Target;
  stage: string;
  smoke: boolean;
  origin: string;
  directory: string;
  choices: Choice[];
  setDelay?: (ms: number) => void;
  expectedSha?: string;
  signal: AbortSignal;
};

export async function measure(browser: Browser, options: Options) {
  const { target, stage, smoke, origin, directory, choices, signal } = options;
  const lab = target === 'lab';
  const samples: Sample[] = [];
  let release: string | undefined;
  let fatal: string | undefined;
  function stop(reason: string) {
    fatal ??= reason;
  }
  async function checkRelease(page: Page) {
    if (lab) {
      return;
    }
    const version = await releaseOf(page);
    release ??= version;
    if (
      version !== release ||
      (options.expectedSha && !version.startsWith(`${options.expectedSha}-`))
    ) {
      throw new Error('배포 SHA가 변경되었거나 요청과 일치하지 않습니다.');
    }
  }
  const groups = pairs(target, smoke);
  for (const group of groups) {
    signal.throwIfAborted();
    const { entry, profile } = group;
    const selected = lab ? labChoices(entry) : choices;
    const ids = selected.map((channel) => channel.id);
    const onboarding = entry === 'recommend' ? onboardingId : null;
    options.setDelay?.(profiles[profile]);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      serviceWorkers: 'block',
      locale: 'ko-KR',
      timezoneId: 'Asia/Seoul',
    });
    try {
      await context.addInitScript(installProbe);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const session = await context.newCDPSession(page);
      const network = await observeNetwork(session, (reason) => {
        stop(reason);
        if (!lab) {
          void context.close().catch(() => undefined);
        }
      });
      let prepared = true;
      let firstDone = 0;
      for (const visit of ['first', 'revisit'] as const) {
        const row: Sample = {
          ...group,
          visit,
          status: 'setup_failed',
          failure: 'setup_failed',
          clickEpoch: null,
          apiStartMs: null,
          apiEndMs: null,
          feedbackMs: null,
          routeEnteredMs: null,
          renderedMs: null,
          transitions: 0,
          feedbackKind: null,
          requests: [],
        };
        const id = sampleId(row);
        const before = retained(samples);
        if (lab) {
          await context.tracing.start({ screenshots: true, snapshots: true, sources: false });
        }
        let clicked = false;
        try {
          if (!prepared) {
            throw new Error('최초 방문 실패');
          }
          if (visit === 'first') {
            const response = await page.goto(origin + entryPaths[entry], {
              waitUntil: 'load',
              timeout: 30000,
            });
            if (!response?.ok() || new URL(page.url()).origin !== origin) {
              throw new Error('진입 화면 오류');
            }
            await checkRelease(page);
            await compareButton(page, entry).waitFor();
            await page.getByRole('checkbox').first().waitFor({ state: 'attached' });
            await page.evaluate(() => document.fonts.ready.then(() => true));
            if (profile !== 'normal') {
              await throttle(session);
            }
          } else {
            await page.goBack({ waitUntil: 'domcontentloaded' });
            await compareButton(page, entry).waitFor();
          }
          if (fatal) {
            throw new Error(fatal);
          }
          network.reset(selected, onboarding);
          const button = await selectChannels(page, entry, selected);
          await button.evaluate(
            (el, names) => window.comparisonProbe.arm(el, names),
            selected.map((c) => c.name),
          );
          if (visit === 'revisit' && Date.now() - firstDone >= 60000) {
            throw new Error('재방문 캐시 기간 초과');
          }
          await button.click({ noWaitAfter: true });
          clicked = true;
          await page.waitForFunction(
            () => {
              const reading = window.comparisonProbe.reading;
              return reading.renderedMs !== null || reading.failure !== null;
            },
            undefined,
            { timeout: 60000, polling: 50 },
          );
          row.failure = null;
        } catch (error) {
          row.failure = clicked ? 'navigation_error' : 'setup_failed';
          if (clicked && error instanceof errors.TimeoutError) {
            row.failure = 'timeout';
          }
          if (lab && prepared) {
            process.stderr.write(`${id} ${String(error).slice(0, 400)}\n`);
          }
          if (!lab && !clicked && prepared) {
            stop('production_preflight');
          }
        }
        if (clicked) {
          const reading = await page.evaluate(readProbe).catch(() => null);
          if (reading?.clickEpoch) {
            row.clickEpoch = reading.clickEpoch;
            row.requests = network.snapshot(reading.clickEpoch);
            Object.assign(row, apiTiming(row.requests));
            row.feedbackMs = reading.feedbackMs;
            row.routeEnteredMs = reading.routeEnteredMs;
            row.renderedMs = reading.renderedMs;
            row.feedbackKind = reading.feedbackKind;
            row.transitions = reading.transitions;
            row.failure ??= reading.failure;
            if (reading.stage && reading.stage !== stage) {
              stop('stage_mismatch');
            }
            if (row.renderedMs !== null && !reading.stage) {
              stop('route_mark_missing');
            }
            const url = new URL(page.url());
            if (
              !row.failure &&
              (url.pathname !== '/compare/result' ||
                !matchesTarget(url, ids, onboarding) ||
                row.requests.some((req) => !req.matchesTarget))
            ) {
              row.failure = 'target_mismatch';
            }
            if (visit === 'first' && row.renderedMs !== null) {
              firstDone = Date.now();
            }
          } else {
            row.failure = 'navigation_error';
          }
          row.status = row.failure ? 'failed' : 'success';
          if (
            row.failure === 'timeout' ||
            (row.requests.some(
              (req) => req.kind === 'api' && (req.status === 408 || req.status === 504),
            ) &&
              row.failure)
          ) {
            row.status = 'timeout';
          }
        }
        if (fatal) {
          row.status = 'failed';
          row.failure = fatal;
        }
        prepared = row.status === 'success';
        samples.push(row);
        await appendFile(join(directory, 'samples.jsonl'), `${JSON.stringify(row)}\n`);
        process.stdout.write(
          `[${samples.length}/${groups.length * 2}] ${id}: ${row.failure ?? row.renderedMs} \n`,
        );
        const keep = retained(samples);
        for (const old of before) {
          if (!keep.has(old)) {
            await rm(join(directory, 'traces', `${old}.zip`), { force: true });
            await rm(join(directory, 'screenshots', `${old}.png`), { force: true });
          }
        }
        if (keep.has(id) && !fatal) {
          const path = join(directory, 'screenshots', `${id}.png`);
          if (lab) {
            await page.screenshot({ path, timeout: 5000 }).catch(() => undefined);
          } else if (prepared) {
            // 공개 자료에는 검증된 게스트 카드만 남긴다.
            const cards = page
              .locator('main[aria-busy=false] ul')
              .filter({ has: page.locator('article h2') })
              .first();
            if (
              (await cards.locator('article h2').count()) === 3 &&
              (await page.getByRole('link', { name: /로그인/ }).count())
            ) {
              await cards.screenshot({ path, timeout: 3000 }).catch(() => undefined);
            }
          }
        }
        if (lab) {
          await context.tracing.stop(
            keep.has(id) && !fatal ? { path: join(directory, 'traces', `${id}.zip`) } : {},
          );
        }
        if (fatal) {
          throw new Error(fatal);
        }
        if (!lab && group.iteration === groups.length && visit === 'revisit') {
          await page.goto(`${origin}/compare`, { waitUntil: 'load', timeout: 30000 });
          await checkRelease(page);
        }
      }
    } finally {
      await context.close();
    }
    if (fatal) {
      throw new Error(fatal);
    }
  }
  return { samples, release };
}
