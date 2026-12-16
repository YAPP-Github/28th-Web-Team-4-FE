import { expect, test, type Page } from '@playwright/test';
import type { AnalyticsEvent } from '@/shared/lib/analytics/events';

const origin = process.env.COMPARISON_TEST_ORIGIN;
const api = '**/api/v1/channel-comparisons?*';
const rendered = 'channel_comparison_rendered';
const failed = 'channel_comparison_failed';
const started = 'channel_comparison_started';
const feedback = 'channel_comparison_feedback_shown';
const entered = 'channel_comparison_route_entered';
type Entry = 'compare' | 'recommend' | 'saved';

type TestWindow = typeof window & {
  comparisonEvents: { name: string; properties: Record<string, unknown> }[];
  analyticsEvents: { name: string; properties: Record<string, unknown> }[];
  captureComparisonTestEvent: (event: AnalyticsEvent) => void;
  throwOnCapture: boolean;
};

test.skip(!origin, 'node --run test:e2e:comparison-analytics로 실행합니다.');
test.use({
  serviceWorkers: 'block',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1440, height: 960 },
});
test.setTimeout(60_000);
test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || /^\/(ingest|sentry-tunnel)/.test(url.pathname)) {
      return route.abort();
    }
    return route.continue();
  });
  await page.addInitScript(() => {
    localStorage.setItem('recommend-result-tutorial-version', '1');
    const target = window as TestWindow;
    target.comparisonEvents = [];
    target.analyticsEvents = [];
    target.captureComparisonTestEvent = (event) => {
      if (target.throwOnCapture) {
        throw new Error('collector unavailable');
      }
      target.analyticsEvents.push(event);
      if (
        [
          'channel_comparison_started',
          'channel_comparison_route_entered',
          'channel_comparison_feedback_shown',
          'channel_comparison_rendered',
          'channel_comparison_failed',
        ].includes(event.name)
      ) {
        target.comparisonEvents.push(event);
      }
    };
  });
});

function events(page: Page) {
  return page.evaluate(() => (window as TestWindow).comparisonEvents);
}

async function select(page: Page, entry: Entry, visit = true) {
  const paths = {
    compare: '/compare',
    recommend: '/recommend/sample',
    saved: '/recommend/saved/saved-sample',
  };
  if (visit) {
    await page.goto(origin + paths[entry]);
  }
  const compare = entry === 'compare';
  const button = page.getByRole('button', {
    name: compare ? /선택한 채널 비교하기/ : /추천받은 채널로 비교하기/,
  });
  await expect(button).toBeVisible({ timeout: 15000 });
  if (await button.isDisabled()) {
    const names = entry === 'recommend' ? ['메타', '유튜브', '구글'] : ['네이버', '카카오', '메타'];
    for (const name of names) {
      if (name === '구글') {
        await page.getByRole('button', { name: '다음 추천 채널 보기' }).click();
      }
      const checkbox = page.getByRole('checkbox', {
        name: new RegExp(name + (compare ? ' 선택' : ' 비교 목록 선택')),
      });
      if (compare) {
        await page.getByText(name, { exact: true }).click({ timeout: 8000 });
      } else {
        await checkbox.click({ timeout: 8000 });
      }
    }
  }
  await expect(button).toBeEnabled();
  return button;
}

async function outcome(page: Page, terminal = rendered, offset = 0) {
  await expect
    .poll(async () => (await events(page)).slice(offset).at(-1)?.name, { timeout: 42000 })
    .toBe(terminal);
  const batch = (await events(page)).slice(offset);
  expect(batch.map((event) => event.name)).toEqual([started, entered, feedback, terminal]);
  const id = batch[0]?.properties?.attempt_id;
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  let previous = 0;
  for (const event of batch) {
    expect(event.properties).toMatchObject({
      attempt_id: id,
      variant: 'before',
      entry_point: batch[0].properties?.entry_point,
      duration_ms: expect.any(Number),
    });
    expect(event.properties).not.toHaveProperty('cache_hit');
    const duration = Number(event.properties?.duration_ms);
    expect(duration).toBeGreaterThanOrEqual(previous);
    previous = duration;
  }
  return batch;
}

for (const entry of ['recommend', 'saved'] as const) {
  test(`${entry} 추천 선택은 비교 시작을 중복 발생시키지 않는다`, async ({ page }) => {
    await select(page, entry);
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (window as TestWindow).analyticsEvents.filter(
              (event) => event.name === 'recommendation_compare_add',
            ).length,
        ),
      )
      .toBe(3);
    const captured = await page.evaluate(() => (window as TestWindow).analyticsEvents);
    expect(captured.filter((event) => event.name === 'channel_comparison_started')).toHaveLength(0);
    expect(
      captured
        .filter((event) => event.name === 'recommendation_compare_add')
        .map((event) => event.properties.selected_count),
    ).toEqual([1, 2, 3]);
    expect(
      captured
        .filter((event) => event.name === 'recommendation_compare_add')
        .every(
          (event) =>
            event.properties.entry_point ===
            (entry === 'saved' ? 'saved_result' : 'recommendation'),
        ),
    ).toBe(true);
    if (entry === 'recommend') {
      await expect
        .poll(async () =>
          page.evaluate(
            () =>
              (window as TestWindow).analyticsEvents.filter(
                (event) => event.name === 'recommendation_view',
              ).length,
          ),
        )
        .toBe(1);
    } else {
      await page.waitForTimeout(800);
      const afterExposure = await page.evaluate(() => (window as TestWindow).analyticsEvents);
      expect(afterExposure.filter((event) => event.name === 'recommendation_view')).toHaveLength(0);
    }
  });
}

for (const entry of ['compare', 'recommend', 'saved'] as const) {
  test(`${entry} 첫 방문과 캐시 재방문`, async ({ page }) => {
    await (await select(page, entry)).click();
    const first = await outcome(page);
    expect(first[0].properties).toMatchObject({
      duration_ms: 0,
      selected_channel_count: 3,
      entry_point: entry === 'compare' ? 'compare' : 'recommend',
    });
    expect(first[3].properties?.repeated_click).toBe(false);
    await page.goBack();
    await (await select(page, entry, false)).click();
    const second = await outcome(page, rendered, 4);
    expect(second[0].properties?.attempt_id).not.toBe(first[0].properties?.attempt_id);
    expect(second[2].properties?.duration_ms).toBe(second[3].properties?.duration_ms);
  });
}

for (const entry of ['compare', 'recommend'] as const) {
  test(`${entry} 연타해도 첫 시각을 유지한다`, async ({ page }) => {
    const button = await select(page, entry);
    const gate = Promise.withResolvers<void>();
    await page.route('**/compare/result?*', async (route) => {
      await gate.promise;
      await route.continue();
    });
    await button.click();
    const gaps = entry === 'compare' ? [787, 1038] : [198];
    for (const gap of gaps) {
      await page.waitForTimeout(gap);
      if (entry === 'compare') {
        await button.click();
      } else {
        await button.press('Enter');
      }
    }
    gate.resolve();
    const batch = await outcome(page);
    expect(batch[3].properties?.repeated_click).toBe(true);
    expect(batch[3].properties?.duration_ms).toBeGreaterThanOrEqual(
      gaps.reduce((sum, n) => sum + n, 0),
    );
  });

  test(`${entry} 최종 API 오류와 재시도`, async ({ page }) => {
    await page.route(api, (route) =>
      route.fulfill({
        status: 500,
        json: { success: false, data: null, error: { code: 'TEST', message: 'test' } },
      }),
    );
    await (await select(page, entry)).click();
    const first = await outcome(page, failed);
    expect(first[3].properties?.failure_reason).toBe('api_error');
    await page.unroute(api);
    await page.goBack();
    await (await select(page, entry, false)).click();
    const second = await outcome(page, rendered, 4);
    expect(second[3].properties?.attempt_id).not.toBe(first[0].properties?.attempt_id);
  });

  test(`${entry} 로딩 중 뒤로 가기`, async ({ page }) => {
    const gate = Promise.withResolvers<void>();
    await page.route(api, async (route) => {
      await gate.promise;
      await route.abort();
    });
    await (await select(page, entry)).click();
    await expect.poll(async () => (await events(page)).at(-1)?.name).toBe(feedback);
    await page.goBack();
    gate.resolve();
    expect((await outcome(page, failed))[3].properties?.failure_reason).toBe('cancelled');
  });
}

test('직접 진입과 결과 내부 변경은 제외한다', async ({ page }) => {
  await page.goto(`${origin}/compare/result?channels=sample-0,sample-1,sample-2`);
  await page.getByRole('button', { name: '메타 비교에서 제거' }).click();
  await expect(page.locator('main[aria-busy=false]')).toBeVisible();
  await expect(page.getByRole('heading', { name: '메타', exact: true })).toHaveCount(0);
  expect(await events(page)).toEqual([]);
});

test('수집기가 실패해도 비교 결과를 표시한다', async ({ page }) => {
  const button = await select(page, 'compare');
  await page.evaluate(() => {
    (window as TestWindow).throwOnCapture = true;
  });
  await button.click();
  await expect(page.getByRole('button', { name: /비교에서 제거/ })).toHaveCount(3);
  expect(await events(page)).toEqual([]);
});

test('실제 게이트웨이 타임아웃은 timeout으로 종료한다', async ({ page }) => {
  await page.route(api, (route) =>
    route.fulfill({ status: 504, json: { success: false, data: null } }),
  );
  await (await select(page, 'compare')).click();
  const batch = await outcome(page, failed);
  expect(batch[3].properties?.failure_reason).toBe('timeout');
});

for (const latency of [15_000, 31_000]) {
  test(`${String(latency)}ms 지연 후 종료 이벤트를 한 번만 보낸다`, async ({ page }) => {
    await page.route(api, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, latency));
      await route.continue();
    });
    await (await select(page, 'compare')).click();
    const batch = await outcome(page, rendered);
    expect(batch[3].properties?.duration_ms).toBeGreaterThanOrEqual(latency);
    await expect(page.getByRole('button', { name: /비교에서 제거/ })).toHaveCount(3);
    expect(await events(page)).toEqual(batch);
  });
}
