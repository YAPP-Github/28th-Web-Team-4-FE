import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Analytics } from '@/shared/lib/analytics/analytics';
import { configureAnalyticsCapture, type AnalyticsCapture } from '@/shared/lib/analytics/capture';
import type { SimulationResponse } from '@/shared/api/generated';

import { SimulatorChannelSelectionButton } from './simulator-channel-selection-button';

const trackMock = vi.hoisted(() =>
  vi.fn<(event: string, properties: Record<string, unknown>) => void>(),
);
vi.mock('@/shared/lib/analytics/track-client', () => ({ trackClientEvent: trackMock }));

const SELECTED_CHANNEL_IDS = ['channel-a', 'channel-b', 'channel-c'] as const;
const onSimulationResultMock = vi.fn<(result: SimulationResponse) => void>();
const onChannelRemoveMock = vi.fn<(channelId: string) => void>();
const estimateMutationFnMock = vi.hoisted(() => vi.fn<(options: unknown) => Promise<unknown>>());

vi.mock('@/features/simulator-filter/api/use-simulator-filter-channels', () => ({
  useSimulatorFilterChannels: () => ({
    channels: [
      { id: 'channel-a', name: '채널 A' },
      { id: 'channel-b', name: '채널 B' },
      { id: 'channel-c', name: '채널 C' },
    ],
    isPending: false,
    isError: false,
  }),
}));

vi.mock('@/shared/api/generated/@tanstack/react-query.gen', () => ({
  estimateSimulationMutation: () => ({ mutationFn: estimateMutationFnMock }),
}));

function renderSimulatorChannelSelectionButton(
  selectedChannelIds: readonly string[] = SELECTED_CHANNEL_IDS,
  initialFilterOpen = false,
) {
  const client = new QueryClient();
  const capture = vi.fn<AnalyticsCapture>();
  configureAnalyticsCapture(client, capture);
  render(
    <QueryClientProvider client={client}>
      <Analytics.Screen name="simulation_result" isLoggedIn>
        <SimulatorChannelSelectionButton
          selectedChannelIds={selectedChannelIds}
          initialFilterOpen={initialFilterOpen}
          onSimulationResult={onSimulationResultMock}
          onChannelRemove={onChannelRemoveMock}
        />
      </Analytics.Screen>
    </QueryClientProvider>,
  );
  return capture;
}

describe('SimulatorChannelSelectionButton', () => {
  beforeEach(() => {
    trackMock.mockReset();
    onSimulationResultMock.mockReset();
    onChannelRemoveMock.mockReset();
    estimateMutationFnMock.mockReset();
    estimateMutationFnMock.mockResolvedValue({
      data: {
        totalBudgetWon: 100_000,
        period: 'W2_3',
        totalEstImpressions: 0,
        totalEstClicks: 0,
        executableChannelCount: 0,
        items: [],
      },
    });
  });

  it('필터 조정 버튼을 누르면 좌측 필터 패널을 연다', async () => {
    const user = userEvent.setup();
    const capture = renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));

    expect(await screen.findByRole('dialog', { name: '필터' })).toBeVisible();
    expect(capture).toHaveBeenCalledExactlyOnceWith({
      name: 'simulation_filter_open',
      properties: { screen: 'simulation_result', is_logged_in: true },
    });
    expect(trackMock).not.toHaveBeenCalled();
    expect(screen.getByText('총 광고 예산')).toBeVisible();
    expect(screen.getByText('매체별 예산 배분')).toBeVisible();
  });

  it('초기 필터 열림 상태를 유지한다', async () => {
    const capture = renderSimulatorChannelSelectionButton(SELECTED_CHANNEL_IDS, true);

    expect(await screen.findByRole('dialog', { name: '필터' })).toBeVisible();
    expect(capture).not.toHaveBeenCalled();
    expect(trackMock).not.toHaveBeenCalled();
  });

  it('필터 패널의 닫기 버튼을 누르면 패널을 닫는다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));
    expect(await screen.findByRole('dialog', { name: '필터' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: '필터 닫기' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '필터' })).not.toBeInTheDocument();
    });
  });

  it('채널별 X 버튼을 누르면 해당 채널 삭제를 요청한다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));
    await user.click(screen.getByRole('button', { name: '채널 A 채널 삭제' }));

    expect(onChannelRemoveMock).toHaveBeenCalledWith('channel-a');
  });

  it('선택 채널이 3개 미만이면 채널 추가 링크를 보여준다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton(['channel-a', 'channel-b']);

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));

    expect(screen.getByRole('link', { name: '채널 추가하기' })).toHaveAttribute(
      'href',
      '/simulator/channels?channelIds=channel-a&channelIds=channel-b',
    );
  });

  it('총 광고 예산 슬라이더를 조작하면 예산 표시를 갱신한다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));

    const slider = await screen.findByRole('slider', { name: '총 광고 예산 슬라이더' });
    slider.focus();
    await user.keyboard('{ArrowRight}');

    expect(slider).toHaveAttribute('aria-valuetext', '20만 원');
    expect(screen.getByText('20만 원')).toBeVisible();
    expect(trackMock).toHaveBeenCalledWith('simulation_budget_update', {
      budget_scope: 'total',
      budget_bucket: 'under_500k',
    });
  });

  it('광고 집행 기간을 선택하면 선택 상태와 적용하기 버튼을 보여준다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));
    await user.click(screen.getByRole('button', { name: '2~3주' }));

    expect(screen.getByRole('button', { name: '2~3주' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '적용하기' })).toBeVisible();
    expect(screen.getByText('0.5만 원')).toBeVisible();
  });

  it('채널별 예산을 모두 사용하면 남은 채널 슬라이더를 비활성화한다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));

    const naverSlider = await screen.findByRole('slider', {
      name: '채널 A 예산 슬라이더',
    });
    naverSlider.focus();
    await user.keyboard('{End}');

    const newscashSlider = screen.getByRole('slider', { name: '채널 B 예산 슬라이더' });

    expect(naverSlider).toHaveAttribute('aria-valuetext', '10만 원');
    expect(newscashSlider).toBeDisabled();
  });

  it('필터를 변경하지 않으면 적용하기 버튼을 비활성화한다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));

    expect(await screen.findByRole('button', { name: '적용하기' })).toBeDisabled();
  });

  it('초기화 버튼을 누르면 모든 필터를 최초 상태로 되돌린다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));

    const slider = await screen.findByRole('slider', { name: '총 광고 예산 슬라이더' });
    slider.focus();
    await user.keyboard('{ArrowRight}');
    await user.click(screen.getByRole('button', { name: '2~3주' }));
    await user.click(screen.getByRole('button', { name: '초기화' }));

    expect(slider).toHaveAttribute('aria-valuetext', '10만 원');
    expect(screen.getByRole('button', { name: '2~3주' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: '적용하기' })).toBeDisabled();
  });

  it('적용하기를 누르면 필터 패널을 닫는다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));
    await user.click(screen.getByRole('button', { name: '2~3주' }));
    await user.click(screen.getByRole('button', { name: '적용하기' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '필터' })).not.toBeInTheDocument();
    });
    expect(onSimulationResultMock).toHaveBeenCalledWith(
      expect.objectContaining({ totalBudgetWon: 100_000 }),
    );
    expect(trackMock).toHaveBeenCalledWith('simulation_duration_select', { period: 'W2_3' });
    expect(trackMock).toHaveBeenCalledWith('budget_simulation_start', {
      budget_bucket: 'under_500k',
      period: 'W2_3',
      channel_count: 3,
    });
    expect(trackMock).toHaveBeenCalledWith('budget_simulation_complete', {
      budget_bucket: 'under_500k',
      period: 'W2_3',
      channel_count: 3,
      executable_channel_count: 0,
      has_shortfall: false,
    });
  });

  it('적용하기를 누르면 선택 채널과 필터 값을 API 요청으로 변환한다', async () => {
    const user = userEvent.setup();
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));
    const totalBudgetSlider = await screen.findByRole('slider', { name: '총 광고 예산 슬라이더' });
    totalBudgetSlider.focus();
    await user.keyboard('{ArrowRight}');
    await user.click(screen.getByRole('button', { name: '2~3주' }));
    await user.click(screen.getByRole('button', { name: '적용하기' }));

    await waitFor(() => expect(estimateMutationFnMock).toHaveBeenCalled());

    expect(estimateMutationFnMock.mock.calls[0]?.[0]).toEqual({
      body: {
        totalBudgetWon: 200_000,
        period: 'W2_3',
        allocations: [
          { channelId: 'channel-a', budgetWon: 0, allocationPct: 0 },
          { channelId: 'channel-b', budgetWon: 0, allocationPct: 0 },
          { channelId: 'channel-c', budgetWon: 0, allocationPct: 0 },
        ],
      },
    });
  });

  it('계산 중 중복 요청을 막고 재계산은 별도 시작으로 기록한다', async () => {
    const user = userEvent.setup();
    let resolveFirst!: (value: unknown) => void;
    estimateMutationFnMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
    );
    renderSimulatorChannelSelectionButton();
    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));
    await user.click(screen.getByRole('button', { name: '2~3주' }));
    const apply = screen.getByRole('button', { name: '적용하기' });
    await user.dblClick(apply);
    expect(estimateMutationFnMock).toHaveBeenCalledTimes(1);
    expect(
      trackMock.mock.calls.filter(([name]) => name === 'budget_simulation_start'),
    ).toHaveLength(1);
    resolveFirst({ data: { executableChannelCount: 0, items: [] } });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: '필터' })).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));
    await user.click(screen.getByRole('button', { name: '1개월' }));
    await user.click(screen.getByRole('button', { name: '적용하기' }));
    await waitFor(() => expect(estimateMutationFnMock).toHaveBeenCalledTimes(2));
    expect(
      trackMock.mock.calls.filter(([name]) => name === 'budget_simulation_start'),
    ).toHaveLength(2);
  });

  it('API 요청이 실패하면 필터 패널을 유지하고 오류를 보여준다', async () => {
    const user = userEvent.setup();
    estimateMutationFnMock.mockRejectedValueOnce(new Error('request failed'));
    renderSimulatorChannelSelectionButton();

    await user.click(screen.getByRole('button', { name: '필터 조정하기' }));
    await user.click(screen.getByRole('button', { name: '2~3주' }));
    await user.click(screen.getByRole('button', { name: '적용하기' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '시뮬레이션 결과를 불러오지 못했어요',
    );
    expect(screen.getByRole('dialog', { name: '필터' })).toBeVisible();
    expect(trackMock).toHaveBeenCalledWith('budget_simulation_fail', {
      budget_bucket: 'under_500k',
      period: 'W2_3',
      channel_count: 3,
      error_code: 'unknown',
    });
    expect(trackMock).not.toHaveBeenCalledWith('budget_simulation_complete', expect.anything());
  });
});
