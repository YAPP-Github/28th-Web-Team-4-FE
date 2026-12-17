import { StrictMode, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Analytics, useAnalytics } from './analytics';
import { configureAnalyticsCapture, type AnalyticsCapture } from './capture';

function setup() {
  const client = new QueryClient();
  const capture = vi.fn<AnalyticsCapture>();
  configureAnalyticsCapture(client, capture);
  const wrap = (children: ReactNode) => (
    <StrictMode>
      <QueryClientProvider client={client}>
        <Analytics.Screen name="recommendation_result" entryPoint="home" isLoggedIn>
          {children}
        </Analytics.Screen>
      </QueryClientProvider>
    </StrictMode>
  );
  return { capture, wrap };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('중첩 영역의 위치와 로그인 상태를 상속하고 원래 클릭 핸들러 뒤에 기록한다', () => {
  const { capture, wrap } = setup();
  const handler = vi.fn<() => void>();
  const { container } = render(
    wrap(
      <Analytics.Scope section="list">
        <Analytics.Scope isLoggedIn={false}>
          <Analytics.Click event="saved_result_open" properties={{ result_type: 'comparison' }}>
            <button type="button" onClick={handler}>
              저장 결과
            </button>
          </Analytics.Click>
        </Analytics.Scope>
      </Analytics.Scope>,
    ),
  );
  const button = screen.getByRole('button');
  expect(container.firstChild).toBe(button);
  fireEvent.click(button);
  expect(handler).toHaveBeenCalledOnce();
  expect(capture).toHaveBeenCalledExactlyOnceWith({
    name: 'saved_result_open',
    properties: {
      result_type: 'comparison',
      screen: 'recommendation_result',
      entry_point: 'home',
      section: 'list',
      is_logged_in: false,
    },
  });
  expect(handler.mock.invocationCallOrder[0]).toBeLessThan(capture.mock.invocationCallOrder[0]);
});

it('미확정 맥락은 생략하고 필수 맥락이 없는 이벤트는 전송하지 않는다', () => {
  const client = new QueryClient();
  const capture = vi.fn<AnalyticsCapture>();
  configureAnalyticsCapture(client, capture);
  function Actions() {
    const track = useAnalytics();
    return (
      <Analytics.Link
        event="home_feature_selected"
        properties={{ feature: 'comparison', placement: 'folder', service_name_prefilled: false }}
        href="/compare"
        onClick={() => {
          track('channel_detail_view', { channel_id: 'sample', rank: 1 });
          track('result_save_attempted', { result_type: 'comparison' });
        }}
      >
        이동
      </Analytics.Link>
    );
  }
  render(
    <QueryClientProvider client={client}>
      <Analytics.Screen name="home">
        <Analytics.Scope section="content">
          <Actions />
        </Analytics.Scope>
      </Analytics.Screen>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('link'));
  expect(capture).toHaveBeenCalledOnce();
  expect(capture.mock.calls[0][0]).toStrictEqual({
    name: 'home_feature_selected',
    properties: {
      screen: 'home',
      section: 'content',
      feature: 'comparison',
      placement: 'folder',
      service_name_prefilled: false,
    },
  });
});

it('성공 콜백은 useAnalytics로 같은 수집기에 전달한다', () => {
  const { wrap, capture } = setup();
  function Save() {
    const track = useAnalytics();
    return (
      <button
        type="button"
        onClick={() => track('recommendation_result_saved', { onboarding_migrated: false })}
      >
        성공
      </button>
    );
  }
  render(wrap(<Save />));
  fireEvent.click(screen.getByRole('button'));
  expect(capture).toHaveBeenCalledExactlyOnceWith({
    name: 'recommendation_result_saved',
    properties: {
      screen: 'recommendation_result',
      entry_point: 'home',
      is_logged_in: true,
      onboarding_migrated: false,
    },
  });
});

function setupView() {
  vi.useFakeTimers();
  let visibility: DocumentVisibilityState = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  const disconnect = vi.fn<() => void>();
  let emit: (ratio: number) => void;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        emit = (ratio) =>
          callback(
            [
              {
                isIntersecting: ratio > 0,
                intersectionRatio: ratio,
                boundingClientRect: { width: 800, height: 3000 },
                intersectionRect: { width: 800, height: ratio * 3000 },
                rootBounds: { width: 1000, height: 1000 },
              } as IntersectionObserverEntry,
            ],
            this as unknown as IntersectionObserver,
          );
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const { capture, wrap } = setup();
  const view = (count: number, key = 1) =>
    wrap(
      <Analytics.View
        event="recommendation_view"
        properties={{ result_count: count }}
        viewKey={key}
      >
        {(ref) => <article ref={ref}>추천 결과</article>}
      </Analytics.View>,
    );
  const result = render(view(1));
  return {
    ...result,
    view,
    capture,
    disconnect,
    emit: (ratio: number) => emit(ratio),
    advance: (ms: number) =>
      act(() => {
        vi.advanceTimersByTime(ms);
      }),
    visible: (state: DocumentVisibilityState) => {
      visibility = state;
      document.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

it('50% 이상 연속 500ms 노출된 경우 최신 속성으로 한 번만 전송한다', () => {
  const { capture, view, rerender, emit, advance, disconnect } = setupView();
  emit(0.8);
  advance(450);
  emit(0.49);
  advance(100);
  emit(0.5);
  advance(499);
  rerender(view(4));
  expect(capture).not.toHaveBeenCalled();
  advance(1);
  expect(capture).toHaveBeenCalledExactlyOnceWith({
    name: 'recommendation_view',
    properties: {
      screen: 'recommendation_result',
      entry_point: 'home',
      is_logged_in: true,
      result_count: 4,
    },
  });
  expect(disconnect).toHaveBeenCalled();
  rerender(view(5));
  emit(1);
  advance(500);
  expect(capture).toHaveBeenCalledOnce();
  rerender(view(5, 2));
  emit(1);
  advance(500);
  expect(capture).toHaveBeenCalledTimes(2);
});

it('비활성 탭에서 측정을 끊고 복귀 시 다시 관찰하며 언마운트 시 타이머를 정리한다', () => {
  const { capture, emit, advance, visible, unmount, disconnect, rerender, view } = setupView();
  emit(1);
  advance(300);
  visible('hidden');
  advance(800);
  visible('visible');
  advance(1000);
  emit(1);
  advance(499);
  expect(capture).not.toHaveBeenCalled();
  advance(1);
  expect(capture).toHaveBeenCalledOnce();
  rerender(view(2, 2));
  emit(1);
  unmount();
  advance(500);
  expect(disconnect).toHaveBeenCalled();
  expect(capture).toHaveBeenCalledOnce();
});

it('클릭에 성공 이벤트나 계약 밖의 속성을 전달할 수 없다', () => {
  const invalid = () => {
    const extra = { result_type: 'comparison', email: 'test@example.com' } as const;
    return (
      <>
        {/* @ts-expect-error 성공은 클릭으로 기록할 수 없다. */}
        <Analytics.Click event="simulation_result_saved" properties={{ channel_count: 3 }}>
          <button type="button" />
        </Analytics.Click>
        {/* @ts-expect-error 변수를 통한 추가 속성도 거부한다. */}
        <Analytics.Click event="saved_result_open" properties={extra}>
          <button type="button" />
        </Analytics.Click>
        {/* @ts-expect-error 화면에서 전달한 인증 정보는 덮어쓸 수 없다. */}
        <Analytics.Click event="comparison_filter_apply" properties={{ is_logged_in: true }}>
          <button type="button" />
        </Analytics.Click>
      </>
    );
  };
  expect(invalid).toBeTypeOf('function');
});

it('화면을 벗어났다가 다시 진입하면 동일한 콘텐츠도 새 노출로 기록한다', () => {
  const { capture, emit, advance, rerender, view } = setupView();
  emit(1);
  advance(500);
  rerender(<></>);
  rerender(view(1));
  emit(1);
  advance(500);
  expect(capture).toHaveBeenCalledTimes(2);
});

it('버튼의 변형, ref와 기존 클릭을 유지하고 분석 전용 속성을 DOM에 전달하지 않는다', () => {
  const { capture, wrap } = setup();
  const ref = vi.fn<(node: HTMLButtonElement | null) => void>();
  const onClick = vi.fn<() => void>();
  render(
    wrap(
      <Analytics.Button
        event="saved_result_open"
        properties={{ result_type: 'comparison' }}
        frame="button"
        tone="stroke"
        badge="배지"
        ref={ref}
        onClick={onClick}
      >
        열기
      </Analytics.Button>,
    ),
  );
  const button = screen.getByRole('button');
  expect(button.textContent).toContain('배지');
  expect(button.hasAttribute('event')).toBe(false);
  expect(button.hasAttribute('properties')).toBe(false);
  fireEvent.click(button);
  expect(ref).toHaveBeenCalledWith(button);
  expect(onClick).toHaveBeenCalledOnce();
  expect(capture).toHaveBeenCalledOnce();
});

it('disabled 버튼은 클릭을 전송하지 않는다', () => {
  const { capture, wrap } = setup();
  render(
    wrap(
      <Analytics.Button event="comparison_filter_apply" properties={{}} frame="cta" disabled>
        적용
      </Analytics.Button>,
    ),
  );
  fireEvent.click(screen.getByRole('button'));
  expect(capture).not.toHaveBeenCalled();
});

it('링크와 버튼을 합성해 같은 이벤트를 기록해도 클릭 한 번만 전송한다', () => {
  const { capture, wrap } = setup();
  const onClick = vi.fn<() => void>();
  render(
    wrap(
      <Analytics.Button
        event="saved_result_open"
        properties={{ result_type: 'comparison' }}
        frame="button"
        nativeButton={false}
        render={
          <Analytics.Link
            event="saved_result_open"
            properties={{ result_type: 'comparison' }}
            href="/compare"
            prefetch={false}
            onClick={onClick}
          />
        }
      >
        이동
      </Analytics.Button>,
    ),
  );
  const link = screen.getByRole('button');
  expect(link.getAttribute('href')).toBe('/compare');
  expect(capture).not.toHaveBeenCalled();
  fireEvent.click(link);
  expect(onClick).toHaveBeenCalledOnce();
  expect(capture).toHaveBeenCalledOnce();
});
