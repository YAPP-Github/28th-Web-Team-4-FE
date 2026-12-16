import { act, renderHook } from '@testing-library/react';
import type { FormEvent } from 'react';
import { takeRecommendEntry } from '@/shared/lib/analytics/recommend-entry';
import { useHomeServiceNameForm } from './use-home-service-name-form';

const { push, track } = vi.hoisted(() => ({
  push: vi.fn<(href: string) => void>(),
  track: vi.fn<(...args: unknown[]) => void>(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/shared/lib/analytics/track-client', () => ({ trackClientEvent: track }));
afterEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
});

it('유효한 홈 입력의 진입과 사전 입력 여부만 기록한다', () => {
  const { result } = renderHook(() => useHomeServiceNameForm());
  const event = { preventDefault: vi.fn<() => void>() } as unknown as FormEvent<HTMLFormElement>;
  act(() => result.current.handleSubmit(event));
  expect(track).not.toHaveBeenCalled();
  act(() => result.current.setServiceName('비밀 서비스명'));
  act(() => result.current.handleSubmit(event));
  expect(track).toHaveBeenCalledExactlyOnceWith('home_feature_selected', {
    feature: 'recommendation',
    placement: 'finder',
    service_name_prefilled: true,
  });
  expect(JSON.stringify(track.mock.calls)).not.toContain('비밀 서비스명');
  expect(takeRecommendEntry()).toBe('home');
  expect(push).toHaveBeenCalledOnce();
});
