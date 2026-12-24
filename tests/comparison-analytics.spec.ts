// oxlint-disable-next-line import/no-relative-parent-imports -- Playwright와 Node 실행기가 같은 선택 순서를 사용한다.
import * as selection from '../scripts/comparison/selection.mts';
import { expect, test, type Page } from '@playwright/test';
import type { AnalyticsEvent } from '@/shared/lib/analytics/events';

const origin = process.env.COMPARISON_TEST_ORIGIN;
const api = '**/api/v1/channel-comparisons?*';
const rendered = 'channel_comparison_rendered';
const failed = 'channel_comparison_failed';
const started = 'channel_comparison_started';
const feedback = 'channel_comparison_feedback_shown';
const entered = 'channel_comparison_route_entered';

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

function observeComparisons(page: Page) {
  const requests: URLSearchParams[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/api/v1/channel-comparisons') && request.method() === 'GET') {
      requests.push(url.searchParams);
    }
  });
  return requests;
}

async function select(page: Page, entry: selection.Entry, visit = true) {
  if (visit) {
    await page.goto(origin + selection.entryPaths[entry]);
  }
  return selection.selectChannels(page, entry);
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
      variant: 'after',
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
    const requests = observeComparisons(page);
    const link = await select(page, entry);
    expect(requests).toHaveLength(0);
    await link.click();
    const first = await outcome(page);
    expect(requests).toHaveLength(1);
    expect(requests[0].getAll('channelIds')).toEqual(
      selection.labChoices(entry).map(({ id }) => id),
    );
    expect(requests[0].get('onboardingId')).toBe(entry === 'recommend' ? 'comparison-guest' : null);
    expect(first[0].properties).toMatchObject({
      duration_ms: 0,
      selected_channel_count: 3,
      entry_point: entry === 'compare' ? 'compare' : 'recommend',
    });
    await page.goBack();
    await (await select(page, entry, false)).click();
    const second = await outcome(page, rendered, 4);
    expect(requests).toHaveLength(1);
    expect(second[0].properties?.attempt_id).not.toBe(first[0].properties?.attempt_id);
    expect(second[2].properties?.duration_ms).toBe(second[3].properties?.duration_ms);
  });
}

async function holdNextResponse(page: Page, pattern: string) {
  const gate = Promise.withResolvers<void>();
  await page.route(
    pattern,
    async (route) => {
      await gate.promise;
      await route.continue();
    },
    { times: 1 },
  );
  return gate.resolve;
}

function cardPositions(page: Page) {
  return page
    .locator('main:visible ul')
    .first()
    .locator(':scope > li')
    .evaluateAll((cards) =>
      cards.map((card) => {
        const { x, y, width, height } = card.getBoundingClientRect();
        return { x, y, width, height };
      }),
    );
}

for (const entry of ['compare', 'recommend'] as const) {
  test(`${entry} 이동 피드백과 첫 조회 스켈레톤을 거쳐 같은 자리에 카드를 표시한다`, async ({
    page,
  }) => {
    const requests = observeComparisons(page);
    const link = await select(page, entry);
    const resumeRoute = await holdNextResponse(page, '**/compare/result?*');
    const resumeApi = await holdNextResponse(page, api);
    const skeleton = page.locator('[data-comparison-skeleton]');
    const title = page.getByRole('heading', {
      name: '선택한 채널별 특징과 성과를 비교한 결과예요',
    });
    try {
      const rsc = page.waitForRequest(
        (request) =>
          new URL(request.url()).pathname === '/compare/result' && request.headers().rsc === '1',
      );
      const requested = page.waitForRequest(api);
      await link.click({ noWaitAfter: true });
      await Promise.all([rsc, requested]);
      const pending = page.getByRole('link', { name: '비교 결과로 이동 중...' });
      await expect(pending).toBeVisible();
      await expect(skeleton).toHaveCount(0);
      resumeRoute();

      await expect(skeleton).toBeVisible();
      await expect(pending).toHaveCount(0);
      await expect(title).toBeInViewport();
      await expect(page.getByText('비교 결과를 불러오고 있어요')).toHaveCount(1);
      await expect(skeleton.getByTestId('comparison-card-skeleton')).toHaveCount(3);
      await expect(skeleton.getByRole('button')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const heading = await title.boundingBox();
      const cards = await cardPositions(page);
      expect(cards).toHaveLength(3);
      expect(cards[0].y).toBe(cards[2].y);
      resumeApi();

      await outcome(page);
      expect(requests).toHaveLength(1);
      await expect(skeleton).toHaveCount(0);
      await expect(page.getByRole('button', { name: /비교에서 제거/ })).toHaveCount(3);
      expect(await title.boundingBox()).toEqual(heading);
      expect(await cardPositions(page)).toEqual(cards);
    } finally {
      resumeRoute();
      resumeApi();
    }
  });
}

for (const entry of ['compare', 'recommend'] as const) {
  test(`${entry} 두 채널로 비교를 시작하고 선택 순서와 온보딩 조건을 유지한다`, async ({
    page,
  }) => {
    const requests = observeComparisons(page);
    await page.goto(origin + selection.entryPaths[entry]);
    const choices = selection.labChoices(entry).slice(0, 2);
    const link = await selection.selectChannels(page, entry, choices);
    await link.click();
    const batch = await outcome(page);
    expect(batch[0].properties.selected_channel_count).toBe(2);
    expect(requests).toHaveLength(1);
    expect(requests[0].getAll('channelIds')).toEqual(choices.map(({ id }) => id));
    expect(requests[0].get('onboardingId')).toBe(entry === 'recommend' ? 'comparison-guest' : null);
    await expect(page.getByLabel('비교할 채널 추가', { exact: true })).toBeVisible();
  });

  test(`${entry} 이동 중 선택을 변경해도 최초 요청으로 결과에 진입한다`, async ({ page }) => {
    const requests = observeComparisons(page);
    const link = await select(page, entry);
    const destination = await link.getAttribute('href');
    if (!destination) {
      throw new Error('비교 결과 링크가 없습니다.');
    }
    const gate = Promise.withResolvers<void>();
    const blocked = Promise.withResolvers<void>();
    await page.route('**/compare/result?*', async (route) => {
      if (route.request().headers().rsc === '1') {
        blocked.resolve();
        await gate.promise;
      }
      await route.continue();
    });
    try {
      const response = page.waitForResponse(api);
      await link.click({ noWaitAfter: true });
      await blocked.promise;
      await (await response).finished();
      if (entry === 'compare') {
        await page.getByText('메타', { exact: true }).click();
      } else {
        await page.getByRole('checkbox', { name: '구글 비교 목록 선택', exact: true }).click();
      }
      const third = selection.labChoices(entry)[2];
      await expect(page.locator('a[href^="/compare/result?"]')).toHaveAttribute(
        'href',
        destination.replace(`,${third.id}`, ''),
      );
    } finally {
      gate.resolve();
    }
    await page.waitForURL((url) => url.pathname === '/compare/result');
    expect(new URL(page.url()).searchParams.toString()).toBe(
      new URL(destination, page.url()).searchParams.toString(),
    );
    await outcome(page);
    expect(requests).toHaveLength(1);
    expect(requests[0].getAll('channelIds')).toEqual(
      selection.labChoices(entry).map(({ id }) => id),
    );
  });
}

for (const entry of ['compare', 'recommend', 'saved'] as const) {
  test(`${entry} 결과 진입 전 뒤로 가면 대기를 해제하고 새 시도로 이동한다`, async ({ page }) => {
    const link = await select(page, entry);
    // 이전 기록도 같은 문서에 두어 라우터의 전환 중단과 기존 링크의 복구를 검증한다.
    await page.evaluate(() => window.history.pushState(null, '', '#selection'));
    const gate = Promise.withResolvers<void>();
    const blocked = Promise.withResolvers<void>();
    await page.route(
      '**/compare/result?*',
      async (route) => {
        blocked.resolve();
        await gate.promise;
        await route.continue();
      },
      { times: 1 },
    );
    try {
      await link.click({ noWaitAfter: true });
      await blocked.promise;
      await expect.poll(async () => (await events(page)).map((e) => e.name)).toEqual([started]);
      const pending = page.getByRole('link', { name: '비교 결과로 이동 중...' });
      await expect(pending).toBeVisible();
      await expect(pending.getByText('비교 결과로 이동 중...')).toHaveAttribute(
        'aria-busy',
        'true',
      );
      await page.goBack();
      await expect(pending).toHaveCount(0);
      await expect(link).toBeVisible();
      await expect(link).toHaveAccessibleName(
        entry === 'compare' ? '선택한 채널 비교하기 (3/3)' : '추천받은 채널로 비교하기 (3/3)',
      );
      await expect(link.locator('[aria-busy=true]')).toHaveCount(0);
      const cancelled = await events(page);
      expect(cancelled.map((e) => e.name)).toEqual([started, failed]);
      expect(cancelled[1].properties).toMatchObject({
        attempt_id: cancelled[0].properties.attempt_id,
        failure_reason: 'cancelled',
      });
    } finally {
      gate.resolve();
    }
    await link.click();
    const retry = await outcome(page, rendered, 2);
    expect(retry[0].properties.attempt_id).not.toBe((await events(page))[0].properties.attempt_id);
  });
}

for (const entry of ['compare', 'recommend'] as const) {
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
    await page.getByRole('button', { name: '다시 시도' }).click();
    await expect(page.getByRole('button', { name: /비교에서 제거/ })).toHaveCount(3);
    expect(await events(page)).toEqual(first);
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
    await expect.poll(async () => (await events(page)).map((e) => e.name)).toContain(entered);
    await expect.poll(async () => (await events(page)).map((e) => e.name)).toContain(feedback);
    await page.goBack();
    gate.resolve();
    expect((await outcome(page, failed))[3].properties?.failure_reason).toBe('cancelled');
  });
}

test.describe('모바일 비교 결과 안내', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('새로고침 후에도 비교 조건에 맞는 예산을 안내한다', async ({ page }) => {
    await page.route('**/api/auth/session', (route) =>
      route.fulfill({ json: { authenticated: true, accessTokenExpiresAt: Date.now() + 600_000 } }),
    );
    await page.route('**/api/users/me', (route) =>
      route.fulfill({ json: { success: true, data: { nickname: '테스트' } } }),
    );
    const details: string[] = [];
    await page.route('**/api/v1/channels/sample-*', (route) => {
      details.push(route.request().url());
      return route.fulfill({
        json: {
          success: true,
          data: { recommendationBasis: { category: 'TRAVEL_ACCOMMODATION' } },
        },
      });
    });
    const result = `${origin}/compare/result?channels=sample-0,sample-1`;
    const basis = page.getByRole('button', { name: '비교 수치 기준 안내' });
    const budget = page.getByRole('button', { name: '예상 수치 계산 안내' });
    const dialog = page.getByRole('dialog');

    await page.goto(`${result}&onboardingId=comparison-guest`);
    await expect(basis).toBeVisible({ timeout: 15000 });
    await page.reload();
    await expect(basis).toBeVisible({ timeout: 15000 });
    expect(details).toHaveLength(0);
    await basis.tap();
    await expect(dialog).toContainText('입력하신 업종은 여행·숙박이에요.');
    expect(details).toHaveLength(1);
    await basis.tap();
    await expect(dialog).toBeHidden();
    await basis.tap();
    await expect(dialog).toContainText('입력하신 업종은 여행·숙박이에요.');
    expect(details).toHaveLength(1);
    await basis.tap();
    await budget.tap();
    await expect(dialog).toContainText('입력하신 예산 기준');
    await page.goto(result);
    await basis.tap();
    await expect(dialog).toContainText('실제 성과는');
    await expect(dialog).not.toContainText('업종');
    await basis.tap();
    await budget.tap();
    await expect(dialog).toContainText('한 달, 예산 100만 원 기준');
    await expect(dialog).toBeInViewport({ ratio: 1 });
  });
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 960 },
]) {
  test(`${viewport.width}px 직접 진입과 채널 변경 중 카드 영역의 배치를 유지한다`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const initial = await holdNextResponse(page, api);
    const skeleton = page.locator('[data-comparison-skeleton]');
    const slot = page.getByTestId('comparison-card-skeleton');
    const main = page.getByRole('main');
    const add = page.getByLabel('비교할 채널 추가', { exact: true });
    const save = page.getByRole('button', { name: '결과 저장하기' });
    const heading = (name: string) => page.getByRole('heading', { name, exact: true, level: 2 });

    const requested = page.waitForRequest(api);
    await page.goto(`${origin}/compare/result?channels=sample-0,sample-1,sample-2`, {
      waitUntil: 'domcontentloaded',
    });
    await requested;
    await expect(skeleton).toBeVisible();
    await expect(slot).toHaveCount(3);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const positions = await cardPositions(page);
    expect(positions).toHaveLength(3);
    if (viewport.width === 390) {
      expect(positions[2].y).toBeGreaterThan(positions[0].y);
    }
    initial();
    await expect(heading('메타')).toBeVisible();
    expect(await cardPositions(page)).toEqual(positions);

    const remove = await holdNextResponse(page, api);
    await page.getByRole('button', { name: '메타 비교에서 제거' }).click();
    await expect(heading('메타')).toHaveCount(0);
    await expect(heading('네이버')).toBeVisible();
    await expect(heading('카카오')).toBeVisible();
    await expect(main).toHaveAttribute('aria-busy', 'true');
    await expect(skeleton).toHaveCount(0);
    await expect(slot).toHaveCount(1);
    await expect(save).toBeDisabled();
    expect(await cardPositions(page)).toEqual(positions);
    remove();
    await expect(add).toBeVisible();
    expect(await cardPositions(page)).toEqual(positions);

    const append = await holdNextResponse(page, api);
    await add.click();
    await page.getByRole('combobox', { name: '추가할 채널 검색' }).fill('유튜브');
    await page.getByRole('option', { name: /유튜브/ }).click();
    await expect(slot).toHaveCount(1);
    await expect(skeleton).toHaveCount(0);
    await expect(heading('네이버')).toBeVisible();
    await expect(heading('카카오')).toBeVisible();
    await expect(save).toBeDisabled();
    expect(await cardPositions(page)).toEqual(positions);
    append();
    await expect(heading('유튜브')).toBeVisible();
    await expect(main).toHaveAttribute('aria-busy', 'false');
    await expect(save).toBeEnabled();
    await expect(slot).toHaveCount(0);
    expect(await cardPositions(page)).toEqual(positions);
    expect(await events(page)).toEqual([]);
  });
}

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

test('같은 탭에서 로그인 시 회원 결과를 조회하고 로그아웃 시 게스트 캐시를 재사용한다', async ({
  page,
}) => {
  let authenticated = false;
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({
      json: authenticated
        ? { authenticated, accessTokenExpiresAt: Date.now() + 600_000 }
        : { authenticated },
    }),
  );
  await page.route('**/api/v1/auth/login/methods', (route) =>
    route.fulfill({ json: { success: true, data: { methods: ['LOCAL'] } } }),
  );
  await page.route('**/api/auth/login', (route) => {
    authenticated = true;
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/users/me', (route) =>
    route.fulfill({ json: { success: true, data: { nickname: '테스트' } } }),
  );
  await page.route('**/api/auth/logout', (route) => {
    authenticated = false;
    return route.fulfill({ status: 204 });
  });

  await page.route('**/api/v1/channel-comparisons?*', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { data: { items: { audienceSummary: string }[] } };
    body.data.items[0].audienceSummary = authenticated ? '회원 타깃' : '게스트 타깃';
    await route.fulfill({ response, json: body });
  });
  const requests = observeComparisons(page);
  const login = page.getByRole('link', { name: '로그인하기', exact: true }).first();
  const badge = page.getByText('적합도 90%', { exact: true });
  await (await select(page, 'compare')).click();
  await expect(login).toBeVisible();
  await expect(badge).toHaveCount(0);
  expect(requests).toHaveLength(1);

  await login.click();
  await page.getByRole('textbox', { name: '이메일' }).fill('member@example.com');
  await page.getByRole('button', { name: '이메일로 시작하기' }).click();
  await page.getByPlaceholder('비밀번호를 입력해 주세요').fill('sample-password');
  await page.getByRole('button', { name: '로그인하기' }).click();
  await expect(badge).toBeVisible();
  await expect(login).toHaveCount(0);
  await expect(page.getByText('회원 타깃').first()).toBeVisible();
  expect(requests).toHaveLength(2);

  await page.getByRole('button', { name: '계정 메뉴 열기' }).click();
  await page.getByRole('menuitem', { name: '로그아웃' }).click();
  await page.waitForURL((url) => url.pathname === '/');
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '전체 채널 비교' })
    .click();
  await (await select(page, 'compare', false)).click();
  await expect(login).toBeVisible();
  await expect(badge).toHaveCount(0);
  expect(requests).toHaveLength(2);
});
