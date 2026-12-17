import { act, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { useVisibleContent } from './use-visible-content';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup() {
  vi.useFakeTimers();
  let visibility: DocumentVisibilityState = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  let resize: () => void;
  const disconnectResize = vi.fn<() => void>();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect = disconnectResize;
    },
  );

  const observers: TestObserver[] = [];
  class TestObserver {
    readonly disconnect = vi.fn<() => void>();
    constructor(
      private readonly callback: IntersectionObserverCallback,
      readonly options: IntersectionObserverInit,
    ) {
      observers.push(this);
    }
    observe() {}
    emit(height: number, overrides: Partial<IntersectionObserverEntry> = {}) {
      this.callback(
        [
          {
            isIntersecting: true,
            boundingClientRect: new DOMRect(0, 0, 800, 3000),
            intersectionRect: new DOMRect(0, 0, 800, height),
            rootBounds: new DOMRect(0, 0, 1000, 1000),
            ...overrides,
          } as IntersectionObserverEntry,
        ],
        this as unknown as IntersectionObserver,
      );
    }
  }
  vi.stubGlobal('IntersectionObserver', TestObserver);
  const report = vi.fn<() => void>();
  function Content({ revision, node }: { revision: number | null; node: number }) {
    const ref = useVisibleContent(report, revision);
    return (
      <div key={node} ref={ref}>
        내용
      </div>
    );
  }
  const content = (revision: number | null, node = 1) => (
    <StrictMode>
      <Content revision={revision} node={node} />
    </StrictMode>
  );
  const view = render(content(1));
  return {
    ...view,
    content,
    report,
    current: () => observers[observers.length - 1],
    resize: () => resize(),
    disconnectResize,
    visible: (state: DocumentVisibilityState) => {
      visibility = state;
      document.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

it('화면 세 배 높이 패널은 전체 면적 1/6에서 통지받아 49%와 50%를 구분한다', () => {
  const { current, report } = setup();
  current().emit(490);
  expect(current().options.threshold).toBeCloseTo(1 / 6, 10);
  advance(500);
  expect(report).not.toHaveBeenCalled();
  current().emit(500);
  advance(499);
  current().emit(499);
  advance(100);
  current().emit(500);
  advance(499);
  expect(report).not.toHaveBeenCalled();
  advance(1);
  expect(report).toHaveBeenCalledOnce();
});

it('가로와 세로가 모두 긴 패널은 각 축의 작은 길이로 계산하고 크기 변경을 반영한다', () => {
  const { current, report, resize, disconnectResize } = setup();
  const wide = {
    boundingClientRect: new DOMRect(0, 0, 2000, 3000),
    intersectionRect: new DOMRect(0, 0, 1000, 490),
  };
  current().emit(490, wide);
  expect(current().options.threshold).toBeCloseTo(1 / 12, 10);
  advance(500);
  expect(report).not.toHaveBeenCalled();
  const previous = current();
  resize();
  expect(previous.disconnect).toHaveBeenCalledOnce();
  current().emit(500);
  expect(current().options.threshold).toBeCloseTo(1 / 6, 10);
  advance(300);
  window.dispatchEvent(new Event('resize'));
  current().emit(500, { rootBounds: new DOMRect(0, 0, 1000, 2000) });
  expect(current().options.threshold).toBeCloseTo(1 / 3, 10);
  advance(500);
  expect(report).not.toHaveBeenCalled();
  current().emit(1000, { rootBounds: new DOMRect(0, 0, 1000, 2000) });
  advance(500);
  expect(report).toHaveBeenCalledOnce();
  expect(disconnectResize).toHaveBeenCalled();
});

it('비교차, 대상·뷰포트·교차 면적이 0인 경우는 기록하지 않는다', () => {
  const { current, report } = setup();
  for (const entry of [
    { isIntersecting: false },
    { boundingClientRect: new DOMRect(0, 0, 800, 0) },
    { rootBounds: new DOMRect(0, 0, 0, 1000) },
    { intersectionRect: new DOMRect() },
  ]) {
    current().emit(500, entry);
    advance(500);
  }
  expect(report).not.toHaveBeenCalled();
});

it('300ms 후 탭을 숨기면 복귀 후 새로 500ms를 측정하고 이전 콜백은 무시한다', () => {
  const { current, report, visible } = setup();
  current().emit(500);
  advance(300);
  const previous = current();
  visible('hidden');
  advance(800);
  visible('visible');
  previous.emit(500);
  advance(500);
  expect(report).not.toHaveBeenCalled();
  current().emit(500);
  advance(499);
  expect(report).not.toHaveBeenCalled();
  advance(1);
  expect(report).toHaveBeenCalledOnce();
});

it('대상 교체 시 측정을 취소하고 같은 키로 전송한 뒤에는 새 키에서만 다시 기록한다', () => {
  const { current, report, content, rerender, unmount, disconnectResize } = setup();
  current().emit(500);
  advance(300);
  const previous = current();
  rerender(content(1, 2));
  previous.emit(500);
  advance(500);
  expect(report).not.toHaveBeenCalled();
  current().emit(500);
  advance(300);
  rerender(content(1, 2));
  advance(200);
  expect(report).toHaveBeenCalledOnce();
  rerender(content(1, 3));
  current().emit(500);
  advance(500);
  expect(report).toHaveBeenCalledOnce();
  rerender(content(2));
  current().emit(500);
  advance(500);
  expect(report).toHaveBeenCalledTimes(2);
  rerender(content(3));
  current().emit(500);
  unmount();
  current().emit(500);
  advance(500);
  expect(report).toHaveBeenCalledTimes(2);
  expect(current().disconnect).toHaveBeenCalled();
  expect(disconnectResize).toHaveBeenCalled();
});

it('DOM이 남아 있어도 키가 null이면 측정을 취소하고 재진입 시 다시 측정한다', () => {
  const { current, report, content, rerender } = setup();
  current().emit(500);
  advance(300);
  const exitingObserver = current();

  rerender(content(null));
  expect(exitingObserver.disconnect).toHaveBeenCalled();
  expect(current()).toBe(exitingObserver);
  exitingObserver.emit(500);
  advance(500);
  expect(report).not.toHaveBeenCalled();

  rerender(content(1));
  current().emit(500);
  advance(499);
  expect(report).not.toHaveBeenCalled();
  advance(1);
  expect(report).toHaveBeenCalledOnce();
});

it('IntersectionObserver 미지원 환경에서는 렌더만으로 노출을 추정하지 않는다', () => {
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', undefined);
  const report = vi.fn<() => void>();
  function Content() {
    return <div ref={useVisibleContent(report, 'a')} />;
  }
  render(<Content />);
  advance(500);
  expect(report).not.toHaveBeenCalled();
});
