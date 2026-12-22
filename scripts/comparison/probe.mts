import type { CDPSession } from 'playwright';
import type { Choice } from './selection.mts';

export const slow4g = { latency: 562.5, downloadThroughput: 180000, uploadThroughput: 84375 };
export async function throttle(session: CDPSession) {
  await session.send('Network.emulateNetworkConditionsByRule', {
    offline: false,
    matchedNetworkConditions: [{ urlPattern: '', ...slow4g }],
  });
  await session.send('Network.overrideNetworkState', {
    offline: false,
    ...slow4g,
    connectionType: 'cellular4g',
  });
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
}

const blocked = [
  '*/ingest*',
  '*/sentry-tunnel*',
  '*://*.posthog.com/*',
  '*://*.sentry.io/*',
  '*://*.google-analytics.com/*',
  '*://*.googletagmanager.com/*',
  '*://*.analytics.google.com/*',
  '*://*.doubleclick.net/*',
];

export type RequestSample = {
  kind: 'api' | 'rsc' | 'js';
  resource: string;
  start: number;
  response: number | null;
  end: number | null;
  status: number | null;
  bytes: number;
  cached: boolean;
  prefetch: boolean;
  failed: boolean;
  matchesTarget: boolean;
};

export function matchesTarget(url: URL, ids: string[], onboarding: string | null) {
  const selected =
    url.pathname === '/compare/result'
      ? url.searchParams.get('channels')?.split(',')
      : url.searchParams.getAll('channelIds');
  return (
    selected?.length === 3 &&
    selected.every((id, index) => id === ids[index]) &&
    url.searchParams.get('onboardingId') === onboarding
  );
}

// CDP MonotonicTime은 초 단위다. 요청 시작의 wallTime으로 브라우저의 시간축과 연결한다.
export function relativeTime(wall: number, start: number, stamp: number, clickEpoch: number) {
  return (wall - clickEpoch / 1000 + stamp - start) * 1000;
}

export async function observeNetwork(session: CDPSession, stop: (reason: string) => void) {
  const requests = new Map<string, { item: RequestSample; mono: number; wall: number }>();
  const forbidden = blocked.map(
    (pattern) => new RegExp(`^${pattern.replaceAll('.', '\\.').replaceAll('*', '.*')}$`),
  );
  let ids: string[] = [];
  let onboarding: string | null = null;
  session.on('Network.requestWillBeSent', ({ requestId, request, type, timestamp, wallTime }) => {
    const url = new URL(request.url);
    const headers = new Headers(request.headers);
    const api = url.pathname === '/api/backend/api/v1/channel-comparisons';
    const rsc = headers.get('rsc') === '1' || url.searchParams.has('_rsc');
    if (!api && !rsc && type !== 'Script') {
      return;
    }
    let kind: RequestSample['kind'] = 'js';
    if (api) {
      kind = 'api';
    } else if (rsc) {
      kind = 'rsc';
    }
    const item: RequestSample = {
      kind,
      resource: kind === 'js' ? (url.pathname.split('/').at(-1) ?? 'script') : url.pathname,
      start: 0,
      response: null,
      end: null,
      status: null,
      bytes: 0,
      cached: false,
      failed: false,
      prefetch:
        headers.has('next-router-prefetch') ||
        headers.has('next-router-segment-prefetch') ||
        headers.get('purpose') === 'prefetch',
      matchesTarget: !api || (request.method === 'GET' && matchesTarget(url, ids, onboarding)),
    };
    requests.set(requestId, { item, mono: timestamp, wall: wallTime });
  });
  session.on('Network.requestServedFromCache', ({ requestId }) => {
    const row = requests.get(requestId);
    if (row) {
      row.item.cached = true;
    }
  });
  session.on('Network.responseReceived', ({ requestId, response, timestamp }) => {
    if (response.status === 429) {
      stop('rate_limit');
    }
    if (forbidden.some((pattern) => pattern.test(response.url))) {
      stop('analytics_response');
    }
    const row = requests.get(requestId);
    if (!row) {
      return;
    }
    row.item.status = response.status;
    const timing = response.timing;
    const received =
      timing && timing.receiveHeadersEnd >= 0
        ? timing.requestTime + timing.receiveHeadersEnd / 1000
        : timestamp;
    row.item.response = received - row.mono;
    row.item.cached ||= response.fromDiskCache === true || response.fromPrefetchCache === true;
  });
  session.on('Network.loadingFinished', ({ requestId, encodedDataLength, timestamp }) => {
    const row = requests.get(requestId);
    if (row) {
      row.item.end = timestamp - row.mono;
      row.item.bytes = encodedDataLength;
    }
  });
  session.on('Network.loadingFailed', ({ requestId, timestamp }) => {
    const row = requests.get(requestId);
    if (row) {
      row.item.end = timestamp - row.mono;
      row.item.failed = true;
    }
  });
  await session.send('Network.enable');
  await session.send('Network.setBlockedURLs', { urls: blocked });
  return {
    reset(choices: Choice[], expectedOnboarding: string | null) {
      requests.clear();
      ids = choices.map((choice) => choice.id);
      onboarding = expectedOnboarding;
    },
    snapshot(clickEpoch: number) {
      return Array.from(requests.values(), ({ item, wall, mono }) => {
        const time = (delta: number | null) =>
          delta === null ? null : relativeTime(wall, mono, mono + delta, clickEpoch);
        return {
          ...item,
          start: relativeTime(wall, mono, mono, clickEpoch),
          response: time(item.response),
          end: time(item.end),
        };
      });
    },
  };
}

export type Reading = {
  clickEpoch: number;
  routeEnteredMs: number | null;
  feedbackMs: number | null;
  renderedMs: number | null;
  feedbackKind: string | null;
  stage: string | null;
  transitions: number;
  failure: string | null;
};

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- DOM Window 선언 병합
  interface Window {
    comparisonProbe: {
      arm: (button: Element, names: string[]) => void;
      reading: Reading;
    };
  }
}

// addInitScript로 직렬화되는 함수다. Node 모듈이나 외부 클로저를 참조하지 않는다.
export function installProbe() {
  if (window !== window.top) {
    return;
  }
  localStorage.setItem('recommend-result-tutorial-version', '1');
  function empty(): Reading {
    return {
      clickEpoch: 0,
      feedbackMs: null,
      feedbackKind: null,
      renderedMs: null,
      routeEnteredMs: null,
      stage: null,
      transitions: 0,
      failure: null,
    };
  }
  const probe = (window.comparisonProbe = { reading: empty(), arm });
  let cleanup = () => {};
  function arm(button: Element, names: string[]) {
    cleanup();
    const reading = (probe.reading = empty());
    function start() {
      const click = performance.mark('comparison:click').startTime;
      reading.clickEpoch = performance.timeOrigin + click;
      let frame = 0;
      function visible(element: Element | null) {
        if (
          !element ||
          !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        ) {
          return false;
        }
        const rect = element.getBoundingClientRect();
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top < innerHeight &&
          rect.bottom > 0 &&
          rect.left < innerWidth &&
          rect.right > 0
        );
      }
      function inspect() {
        frame = 0;
        const elapsed = performance.now() - click;
        const result = location.pathname === '/compare/result';
        const cards = Array.from(
          document.querySelectorAll('main[aria-busy="false"] article h2'),
        ).filter(visible);
        const complete =
          result &&
          cards.length === 3 &&
          names.every((name) => cards.some((card) => card.textContent?.trim() === name));
        const error = result && visible(document.querySelector('main [role=alert]'));
        let kind: string | null = null;
        if (complete) {
          kind = 'cards';
        } else if (error) {
          kind = 'error';
        } else if (
          visible(button) &&
          (button.matches(':disabled,[aria-busy=true],[data-pending]') ||
            button.querySelector('[data-pending=true]'))
        ) {
          kind = 'button';
        } else if (
          result &&
          visible(document.querySelector('main [role=status], [data-comparison-skeleton]'))
        ) {
          kind = 'loading';
        }
        if (kind && reading.feedbackMs === null) {
          performance.mark('comparison:feedback');
          reading.feedbackMs = elapsed;
          reading.feedbackKind = kind;
        }
        if (complete) {
          performance.mark('comparison:rendered');
          reading.renderedMs = elapsed;
        }
        if (error) {
          reading.failure = 'api_error';
        }
        if (error || complete) {
          cleanup();
        }
      }
      function schedule() {
        if (!frame) {
          frame = requestAnimationFrame(inspect);
        }
      }
      const observer = new MutationObserver(schedule);
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      });
      cleanup = () => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      };
      schedule();
    }
    button.addEventListener('click', start, { capture: true, once: true });
    cleanup = () => button.removeEventListener('click', start, true);
  }
}

export function readProbe(): Reading {
  const reading = window.comparisonProbe.reading;
  const routes = performance
    .getEntriesByType('mark')
    .filter(
      (e) =>
        e.name.startsWith('comparison:route:') &&
        performance.timeOrigin + e.startTime >= reading.clickEpoch,
    );
  const route = routes[0];
  return {
    ...reading,
    transitions: routes.length,
    stage: route?.name.split(':').at(-1) ?? null,
    routeEnteredMs: route ? performance.timeOrigin + route.startTime - reading.clickEpoch : null,
  };
}
