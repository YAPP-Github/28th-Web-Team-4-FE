import { act, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { useVisibleContent } from './use-visible-content';

it('긴 콘텐츠도 화면에 보이는 영역의 절반이 500ms 유지될 때 한 번만 기록한다', () => {
  vi.useFakeTimers();
  let emit: (height: number) => void = () => {};
  const disconnect = vi.fn<() => void>();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        emit = (height) =>
          callback(
            [
              {
                isIntersecting: height > 0,
                boundingClientRect: { width: 800, height: 4000 },
                intersectionRect: { width: 800, height },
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
  const report = vi.fn<() => void>();
  function Content({ revision }: { revision: number }) {
    const ref = useVisibleContent(report, revision);
    return <div ref={ref}>내용</div>;
  }
  const { rerender, unmount } = render(
    <StrictMode>
      <Content revision={1} />
    </StrictMode>,
  );
  act(() => {
    emit(499);
    vi.advanceTimersByTime(600);
  });
  expect(report).not.toHaveBeenCalled();
  act(() => {
    emit(500);
    vi.advanceTimersByTime(499);
  });
  expect(report).not.toHaveBeenCalled();
  act(() => {
    emit(100);
    vi.advanceTimersByTime(100);
    emit(500);
    vi.advanceTimersByTime(500);
  });
  expect(report).toHaveBeenCalledOnce();
  act(() => {
    emit(500);
    vi.advanceTimersByTime(500);
  });
  expect(report).toHaveBeenCalledOnce();
  rerender(
    <StrictMode>
      <Content revision={2} />
    </StrictMode>,
  );
  act(() => {
    emit(500);
    vi.advanceTimersByTime(500);
  });
  expect(report).toHaveBeenCalledTimes(2);
  unmount();
  expect(disconnect).toHaveBeenCalled();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('비활성 탭에서는 관찰을 멈추고 복귀 후 새로 500ms를 측정한다', () => {
  vi.useFakeTimers();
  let visibility: DocumentVisibilityState = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  let emit: () => void = () => {};
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        emit = () =>
          callback(
            [
              {
                isIntersecting: true,
                boundingClientRect: { width: 800, height: 600 },
                intersectionRect: { width: 800, height: 600 },
                rootBounds: { width: 1000, height: 1000 },
              } as IntersectionObserverEntry,
            ],
            this as unknown as IntersectionObserver,
          );
      }
      observe() {}
      disconnect() {}
    },
  );
  const report = vi.fn<() => void>();
  function Content() {
    const ref = useVisibleContent(report, 'a');
    return <div ref={ref}>내용</div>;
  }
  const { unmount } = render(<Content />);
  act(() => {
    emit();
    vi.advanceTimersByTime(400);
    visibility = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(1000);
  });
  expect(report).not.toHaveBeenCalled();
  act(() => {
    visibility = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    emit();
    vi.advanceTimersByTime(500);
  });
  expect(report).toHaveBeenCalledOnce();
  unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
