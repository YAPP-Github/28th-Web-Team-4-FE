/** iOS에서 키보드가 가린 영역에 따른 내부 스크롤을 검증한다. */
import { act, renderHook } from '@testing-library/react';

import { useOnboardingVisualViewport } from './use-onboarding-visual-viewport';

function nextFrame() {
  act(() => {
    vi.advanceTimersToNextFrame();
  });
}

function setup({ ios = true, stepHeight = 206 } = {}) {
  const viewport = Object.assign(new EventTarget(), { height: 547, pageTop: 0, scale: 1 });
  vi.stubGlobal('visualViewport', viewport);
  vi.stubGlobal('CSS', { supports: () => ios });
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(547);
  const container = document.createElement('main');
  const step = document.createElement('div');
  const input = document.createElement('input');
  const secondInput = document.createElement('input');
  step.append(input, secondInput);
  container.append(step);
  document.body.append(container);
  container.getBoundingClientRect = () => new DOMRect(0, 151 - window.scrollY, 375, 396);
  step.getBoundingClientRect = () =>
    new DOMRect(0, 291 - container.scrollTop - window.scrollY, 375, stepHeight);
  input.getBoundingClientRect = () =>
    new DOMRect(0, 372 - container.scrollTop - window.scrollY, 245, 22);
  secondInput.getBoundingClientRect = () => input.getBoundingClientRect();
  const containerRef = { current: container };
  const activeStepRef = { current: step };
  const hook = renderHook(() => useOnboardingVisualViewport(containerRef, activeStepRef));

  function resize(height: number) {
    act(() => {
      viewport.height = height;
      viewport.dispatchEvent(new Event('resize'));
    });
    nextFrame();
  }
  act(() => input.focus());
  return { ...hook, container, viewport, input, secondInput, resize };
}

describe('useOnboardingVisualViewport', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    document.querySelector('main')?.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('작은 화면에서 질문과 다음 버튼이 키보드 위에 들어오도록 내부 스크롤만 이동한다', () => {
    const { container, result, input, resize } = setup();
    resize(343);
    expect(result.current).toBe(204);
    expect(container.scrollTop).toBe(147);
    expect(input.getBoundingClientRect().bottom).toBeLessThan(343);
    act(() => input.blur());
    resize(547);
    expect(result.current).toBe(0);
    expect(container.scrollTop).toBe(147);
  });

  it('긴 질문에서는 입력칸만 보이게 하고 옆 입력칸으로 옮겨도 다시 움직이지 않는다', () => {
    const { container, secondInput, resize } = setup({ stepHeight: 600 });
    resize(343);
    expect(container.scrollTop).toBe(63);
    act(() => secondInput.focus());
    nextFrame();
    expect(container.scrollTop).toBe(63);
  });

  it('iOS가 이미 문서 자체를 이동했다면 그 거리를 중복 반영하지 않는다', () => {
    const { container, viewport, result, resize } = setup();
    vi.stubGlobal('scrollY', 204);
    viewport.pageTop = 204;
    resize(343);
    expect(container.scrollTop).toBe(0);
    expect(result.current).toBe(0);
  });

  it('키보드 높이가 그대로여도 새로 포커스한 입력칸을 노출한다', () => {
    const { container, secondInput, resize } = setup({ stepHeight: 600 });
    resize(343);
    act(() => secondInput.focus());
    secondInput.getBoundingClientRect = () => new DOMRect(0, 500 - container.scrollTop, 100, 22);
    nextFrame();
    expect(secondInput.getBoundingClientRect().bottom).toBeLessThanOrEqual(343);
  });

  it('직접 스크롤한 동안에는 위치를 강제로 되돌리지 않는다', () => {
    const { container, resize, secondInput } = setup();
    resize(343);
    container.dispatchEvent(new Event('touchmove'));
    container.scrollTop = 50;
    resize(330);
    expect(container.scrollTop).toBe(50);
    act(() => secondInput.focus());
    nextFrame();
    expect(secondInput.getBoundingClientRect().bottom).toBeLessThan(330);
  });

  it('입력칸이 제거된 후에는 다음 질문의 스크롤에 개입하지 않는다', () => {
    const { container, input, result, resize } = setup();
    resize(343);
    input.remove();
    container.scrollTop = 210;
    resize(420);
    expect(result.current).toBe(0);
    expect(container.scrollTop).toBe(210);
  });

  it('사용자가 화면을 확대하면 입력 위치를 강제로 바꾸지 않는다', () => {
    const { container, viewport, resize } = setup();
    viewport.scale = 1.5;
    resize(343);
    expect(container.scrollTop).toBe(0);
  });

  it('iOS 외에서는 가상 키보드 보정을 적용하지 않는다', () => {
    const { container, result, resize } = setup({ ios: false });
    resize(343);
    expect(container.scrollTop).toBe(0);
    expect(result.current).toBe(0);
  });

  it('화면을 벗어나면 표시 영역 변경을 구독하지 않는다', () => {
    const { unmount, container, resize } = setup();
    unmount();
    resize(343);
    expect(container.scrollTop).toBe(0);
  });
});
