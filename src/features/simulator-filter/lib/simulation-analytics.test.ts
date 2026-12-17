import { getSimulationAnalyticsProperties } from './simulation-analytics';

it('계산 요청의 원 단위 금액과 채널별 배분 정보에서 구간·기간·개수만 추출한다', () => {
  expect(
    getSimulationAnalyticsProperties({
      totalBudgetWon: 2_000_000,
      period: 'M1',
      allocations: [
        { channelId: 'channel-a', budgetWon: 500_000, allocationPct: 25 },
        { channelId: 'channel-b', budgetWon: 1_500_000, allocationPct: 75 },
      ],
    }),
  ).toEqual({
    budget_bucket: '2m_to_under_5m',
    period: 'M1',
    channel_count: 2,
  });
});
