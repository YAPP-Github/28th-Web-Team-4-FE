import type { ComponentProps, ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SimulatorFilterPanel } from '@/features/simulator-filter';
import type { SimulationResponse } from '@/shared/api/generated';

import { SimulatorSaveAction } from './simulator-save-action';

type SaveSimulationCallbacks = {
  onError?: (error: unknown) => void;
  onSuccess?: () => void;
};

const { mutateMock, resetMock, showToastMock, trackClientEventMock, mutationState } = vi.hoisted(
  () => ({
    mutateMock: vi.fn<(options: unknown, callbacks?: SaveSimulationCallbacks) => void>(),
    resetMock: vi.fn<() => void>(),
    showToastMock: vi.fn<(options: unknown) => void>(),
    trackClientEventMock: vi.fn<(event: string, properties?: Record<string, unknown>) => void>(),
    mutationState: {
      isPending: false,
      isSuccess: false,
    },
  }),
);

const estimateMock = vi.hoisted(() => vi.fn<() => Promise<unknown>>());

vi.mock('@/shared/api/generated/@tanstack/react-query.gen', () => ({
  estimateSimulationMutation: () => ({ mutationFn: estimateMock }),
}));

vi.mock('@/features/simulator-filter/api/use-simulator-filter-channels', () => ({
  useSimulatorFilterChannels: () => ({
    channels: [{ id: 'channel-a', name: '채널 A' }],
    isPending: false,
    isError: false,
  }),
}));

vi.mock('@/pages/simulator/api/use-save-simulation', () => ({
  useSaveSimulation: () => ({
    ...mutationState,
    mutate: mutateMock,
    reset: resetMock,
  }),
}));

vi.mock('@/shared/ui/toast', () => ({
  showToast: showToastMock,
  showWarningToast: vi.fn<(description: string, options?: unknown) => void>(),
}));

vi.mock('@/shared/lib/analytics/track-client', () => ({
  trackClientEvent: trackClientEventMock,
}));

vi.mock('motion/react', () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  motion: {
    span: ({
      animate: _animate,
      children,
      exit: _exit,
      initial: _initial,
      transition: _transition,
      ...props
    }: ComponentProps<'span'> & {
      animate?: unknown;
      exit?: unknown;
      initial?: unknown;
      transition?: unknown;
    }) => <span {...props}>{children}</span>,
  },
  useReducedMotion: () => false,
}));

const SIMULATION_RESULT: SimulationResponse = {
  simulationId: null,
  totalBudgetWon: 1_000_000,
  period: 'M1',
  totalEstImpressions: 38_000,
  totalEstClicks: 1_100,
  executableChannelCount: 1,
  items: [
    {
      channelId: 'channel-a',
      channelName: '채널 A',
      iconUrl: null,
      channelProductId: 'product-a',
      allocatedBudgetWon: 500_000,
      allocationPct: null,
      estImpressions: { min: 10_000, max: 20_000 },
      estClicks: { min: 300, max: 400 },
      cpcWon: 580,
      cpmWon: null,
      minBudgetWon: null,
      isExecutable: true,
      shortfallWon: null,
      basisNote: '기준 데이터',
    },
  ],
};

describe('SimulatorSaveAction', () => {
  beforeEach(() => {
    mutateMock.mockReset();
    resetMock.mockReset();
    showToastMock.mockReset();
    trackClientEventMock.mockReset();
    mutationState.isPending = false;
    mutationState.isSuccess = false;
  });

  it('시뮬레이션 결과가 없으면 저장 버튼을 비활성화한다', () => {
    render(<SimulatorSaveAction />);

    expect(screen.getByRole('button', { name: '결과 저장하기' })).toBeDisabled();
  });

  it('시뮬레이션 결과를 저장 API 요청으로 변환한다', async () => {
    const user = userEvent.setup();

    render(<SimulatorSaveAction simulationResult={SIMULATION_RESULT} />);

    await user.click(screen.getByRole('button', { name: '결과 저장하기' }));
    await user.type(screen.getByRole('textbox', { name: '서비스명' }), '채소집');
    await user.click(screen.getByRole('button', { name: /^저장하기$/ }));

    expect(mutateMock).toHaveBeenCalledWith(
      {
        body: {
          serviceName: '채소집',
          totalBudgetWon: 1_000_000,
          period: 'M1',
          allocations: [
            {
              channelId: 'channel-a',
              budgetWon: 500_000,
              allocationPct: 0,
            },
          ],
        },
      },
      expect.objectContaining({
        onError: expect.any(Function),
        onSuccess: expect.any(Function),
      }),
    );
  });

  it('저장 성공 시 마이페이지 저장 완료 토스트를 보여준다', async () => {
    const user = userEvent.setup();

    render(<SimulatorSaveAction simulationResult={SIMULATION_RESULT} />);

    await user.click(screen.getByRole('button', { name: '결과 저장하기' }));
    await user.type(screen.getByRole('textbox', { name: '서비스명' }), '채소집');
    await user.click(screen.getByRole('button', { name: /^저장하기$/ }));
    mutateMock.mock.calls[0]?.[1]?.onSuccess?.();

    expect(showToastMock).toHaveBeenCalledWith({
      id: 'simulator-save-success',
      description: '마이페이지에 결과를 저장했어요',
      type: 'success',
    });
    expect(trackClientEventMock.mock.calls).toEqual([
      ['result_save_attempted', { result_type: 'simulation', is_logged_in: true }],
      ['result_save_submitted', { result_type: 'simulation' }],
      ['simulation_result_saved', { channel_count: 1 }],
    ]);
  });

  it('결과 저장하기를 누르면 서비스명 입력 모달을 연다', async () => {
    const user = userEvent.setup();

    render(<SimulatorSaveAction simulationResult={SIMULATION_RESULT} />);

    await user.click(screen.getByRole('button', { name: '결과 저장하기' }));

    expect(screen.getByRole('heading', { name: '어떤 이름으로 결과를 저장할까요?' })).toBeVisible();
    expect(mutateMock).not.toHaveBeenCalled();
  });

  it('서비스명 입력 모달에서 취소하면 저장하지 않는다', async () => {
    const user = userEvent.setup();

    render(<SimulatorSaveAction simulationResult={SIMULATION_RESULT} />);

    await user.click(screen.getByRole('button', { name: '결과 저장하기' }));
    await user.click(screen.getByRole('button', { name: '취소' }));

    expect(
      screen.queryByRole('heading', { name: '어떤 이름으로 결과를 저장할까요?' }),
    ).not.toBeInTheDocument();
    expect(mutateMock).not.toHaveBeenCalled();
    expect(trackClientEventMock).toHaveBeenCalledWith('result_save_attempted', {
      result_type: 'simulation',
      is_logged_in: true,
    });
    expect(trackClientEventMock).not.toHaveBeenCalledWith(
      'result_save_submitted',
      expect.anything(),
    );
    expect(trackClientEventMock).not.toHaveBeenCalledWith(
      'budget_simulation_save_fail',
      expect.anything(),
    );
  });

  it('계산과 저장이 같은 예산과 오류를 동일하게 분류하고 허용된 속성만 기록한다', async () => {
    const user = userEvent.setup();
    const response = new Response('private@example.com', { status: 429 });
    const error = new Error('응답 오류 원문', { cause: { response } });
    estimateMock.mockRejectedValueOnce(error);
    const filter = render(
      <QueryClientProvider client={new QueryClient()}>
        <SimulatorFilterPanel
          open
          selectedChannelIds={['channel-a']}
          onOpenChange={vi.fn<(open: boolean) => void>()}
          onSimulationResult={vi.fn<(result: SimulationResponse) => void>()}
        />
      </QueryClientProvider>,
    );

    (await screen.findByRole('slider', { name: '총 광고 예산 슬라이더' })).focus();
    await user.keyboard('{End}');
    screen.getByRole('slider', { name: '채널 A 예산 슬라이더' }).focus();
    await user.keyboard('{End}');
    await user.click(screen.getByRole('button', { name: '1개월' }));
    await user.click(screen.getByRole('button', { name: '적용하기' }));
    expect(await screen.findByRole('alert')).toBeVisible();
    filter.unmount();

    render(
      <SimulatorSaveAction
        simulationResult={{ ...SIMULATION_RESULT, totalBudgetWon: 10_000_000 }}
      />,
    );
    await user.click(screen.getByRole('button', { name: '결과 저장하기' }));
    await user.type(screen.getByRole('textbox', { name: '서비스명' }), '민감한 이름');
    await user.click(screen.getByRole('button', { name: /^저장하기$/ }));
    mutateMock.mock.calls[0]?.[1]?.onError?.(error);

    const properties = { budget_bucket: '5m_to_10m', period: 'M1', channel_count: 1 };
    const failure = { ...properties, error_code: 'rate_limited' };
    expect(trackClientEventMock.mock.calls).toEqual([
      ['simulation_budget_update', { budget_scope: 'total', budget_bucket: '5m_to_10m' }],
      [
        'simulation_budget_update',
        { budget_scope: 'channel', budget_bucket: '5m_to_10m', channel_id: 'channel-a' },
      ],
      ['simulation_duration_select', { period: 'M1' }],
      ['budget_simulation_start', properties],
      ['budget_simulation_fail', failure],
      ['result_save_attempted', { result_type: 'simulation', is_logged_in: true }],
      ['result_save_submitted', { result_type: 'simulation' }],
      ['budget_simulation_save_fail', failure],
    ]);
    expect(response.bodyUsed).toBe(false);
  });

  it('records a submitted request and one categorized failure without the service name', async () => {
    const user = userEvent.setup();
    render(<SimulatorSaveAction simulationResult={SIMULATION_RESULT} />);
    await user.click(screen.getByRole('button', { name: '결과 저장하기' }));
    await user.type(screen.getByRole('textbox', { name: '서비스명' }), '민감한 이름');
    await user.click(screen.getByRole('button', { name: /^저장하기$/ }));
    mutateMock.mock.calls[0]?.[1]?.onError?.(new TypeError('network failed'));
    expect(trackClientEventMock).toHaveBeenCalledWith('result_save_submitted', {
      result_type: 'simulation',
    });
    expect(trackClientEventMock).toHaveBeenCalledWith('budget_simulation_save_fail', {
      budget_bucket: '500k_to_under_2m',
      period: 'M1',
      channel_count: 1,
      error_code: 'network_error',
    });
  });
});
