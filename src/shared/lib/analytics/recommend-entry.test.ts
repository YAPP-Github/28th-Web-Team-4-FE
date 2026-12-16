import { markRecommendEntry, takeRecommendEntry } from './recommend-entry';

afterEach(() => {
  sessionStorage.clear();
  vi.useRealTimers();
});
it('같은 탭의 홈 진입을 한 번만 사용한다', () => {
  markRecommendEntry();
  expect(takeRecommendEntry()).toBe('home');
  expect(takeRecommendEntry()).toBe('direct');
});
it('시간이 지난 홈 진입은 사용하지 않는다', () => {
  vi.useFakeTimers();
  markRecommendEntry();
  vi.advanceTimersByTime(30_000);
  expect(takeRecommendEntry()).toBe('direct');
});
