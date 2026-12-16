import { renderHook } from '@testing-library/react';
import { useComparisonTracking } from '@/features/channel-comparison';
import { useComparisonResultTracking } from './use-comparison-result-tracking';

vi.mock('@/features/channel-comparison', () => ({
  useComparisonTracking: vi.fn<typeof useComparisonTracking>(),
}));

const channelIds = ['a', 'b', 'c'];
const query = { isPending: false, isError: false, error: null, isPlaceholderData: false };

it.each([
  { label: '로딩', pending: true, expected: 'loading' },
  { label: '이전 결과 유지', placeholder: true, expected: null },
  { label: '카드 누락', ids: ['a', 'b'], expected: 'api_error' },
  { label: '카드 중복', ids: ['a', 'b', 'b'], expected: 'api_error' },
  { label: '세 카드 준비', expected: 'rendered' },
])('$label 상태를 계측에 전달한다', ({ pending, placeholder, ids, expected }) => {
  renderHook(() =>
    useComparisonResultTracking({
      channelIds,
      onboardingId: null,
      query: { ...query, isPending: !!pending, isPlaceholderData: !!placeholder },
      displayedChannels: (ids ?? channelIds).map((id) => ({ id })),
    }),
  );
  expect(useComparisonTracking).toHaveBeenLastCalledWith(
    expect.objectContaining({ channelIds }),
    expected,
  );
});
