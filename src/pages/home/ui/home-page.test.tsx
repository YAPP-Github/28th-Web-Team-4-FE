import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { configureAnalyticsCapture, type AnalyticsCapture } from '@/shared/lib/analytics/capture';
import { myProfileQueryKey } from '@/shared/lib/query-keys';
import { takeRecommendEntry } from '@/shared/lib/analytics/recommend-entry';
import { trackClientEvent } from '@/shared/lib/analytics/track-client';
import { authSessionQueryKey } from '@/features/auth/session/model/auth-session-query';

import { HomePage } from './home-page';

beforeAll(() => {
  if (typeof window !== 'undefined') {
    window.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof window.IntersectionObserver;
  }
});

vi.mock('@/shared/lib/analytics/track-client', () => ({
  trackClientEvent: vi.fn<typeof trackClientEvent>(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn<() => void>(), refresh: vi.fn<() => void>() }),
}));

function renderHomePage(authenticated: boolean | null = false) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnMount: false,
      },
    },
  });

  if (authenticated !== null) {
    queryClient.setQueryData(
      authSessionQueryKey,
      authenticated
        ? { authenticated: true, accessTokenExpiresAt: Date.now() + 10_000 }
        : { authenticated: false },
    );
  }

  if (authenticated) {
    queryClient.setQueryData(myProfileQueryKey, { nickname: '테스트' });
  }
  const capture = vi.fn<AnalyticsCapture>();
  configureAnalyticsCapture(queryClient, capture);
  render(
    <QueryClientProvider client={queryClient}>
      <HomePage />
    </QueryClientProvider>,
  );
  return capture;
}

describe('HomePage', () => {
  it('세션 확인 전에는 홈 클릭을 비회원 클릭으로 추정하지 않는다', () => {
    const capture = renderHomePage(null);
    fireEvent.click(screen.getByRole('button', { name: '3초 만에 시작하기' }));
    expect(capture.mock.calls[0][0].properties).not.toHaveProperty('is_logged_in');
    expect(takeRecommendEntry()).toBe('home');
  });

  it('추천 링크만 진입 정보를 남기고 모든 CTA는 클릭당 한 번씩 기록한다', () => {
    const capture = renderHomePage();
    expect(capture).not.toHaveBeenCalled();

    const links = [
      ['3초 만에 시작하기', 'recommendation', 'hero'],
      ['채널 추천받기', 'recommendation', 'folder'],
      ['채널 비교하기', 'comparison', 'folder'],
      ['예산 시뮬레이션 하기', 'simulator', 'folder'],
      ['바로 채널 추천받기', 'recommendation', 'final_cta'],
    ] as const;
    for (const [name, feature, placement] of links) {
      for (const link of screen.getAllByRole('button', { name })) {
        fireEvent.click(link);
        expect(capture).toHaveBeenCalledExactlyOnceWith({
          name: 'home_feature_selected',
          properties: {
            screen: 'home',
            is_logged_in: false,
            feature,
            placement,
            service_name_prefilled: false,
          },
        });
        expect(takeRecommendEntry()).toBe(feature === 'recommendation' ? 'home' : 'direct');
        capture.mockClear();
      }
    }
    expect(trackClientEvent).not.toHaveBeenCalled();
  });

  it('로그인한 홈에서 Enter는 유효한 서비스명만 제출하고 원문을 기록하지 않는다', async () => {
    const user = userEvent.setup();
    const capture = renderHomePage(true);
    const field = screen.getByRole('textbox', { name: '서비스 이름' });
    await user.type(field, '  {Enter}');
    expect(trackClientEvent).not.toHaveBeenCalled();

    await user.type(field, 'private-service');
    expect(screen.getByRole('button', { name: '추천 시작하기' })).toBeEnabled();
    await user.keyboard('{Enter}');
    expect(trackClientEvent).toHaveBeenCalledExactlyOnceWith('home_feature_selected', {
      feature: 'recommendation',
      placement: 'finder',
      service_name_prefilled: true,
    });
    expect(capture).not.toHaveBeenCalled();
    expect(takeRecommendEntry()).toBe('home');
  });

  it('renders the public marketing landing content when not logged in', () => {
    renderHomePage(false);

    expect(screen.getByText('Find your channel, Fuel your growth')).toBeInTheDocument();
    const heroHeading = screen.getByRole('heading', { level: 1 });
    expect(heroHeading).toHaveTextContent('내게 맞는 광고 채널을 한눈에!');
    expect(heroHeading).toHaveTextContent('광고 채널 고민, 여기서 끝내 보세요');
    expect(screen.getByText('3초 만에 시작하기')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3초 만에 시작하기' })).toHaveAttribute(
      'href',
      '/recommend',
    );
    expect(screen.getByRole('button', { name: '바로 채널 추천받기' })).toHaveAttribute(
      'href',
      '/recommend',
    );
    for (const recommendationButton of screen.getAllByRole('button', {
      name: '채널 추천받기',
    })) {
      expect(recommendationButton).toHaveAttribute('href', '/recommend');
    }
    expect(screen.getByText('© 2026 CHAESOZIP. ALL RIGHTS RESERVED')).toBeInTheDocument();
    expect(screen.getByText('개인정보 처리방침')).toBeInTheDocument();
  });

  it('renders the personalized service finder when logged in', () => {
    renderHomePage(true);

    expect(screen.getByText('FIND YOUR FIT')).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText('광고하고 싶은 서비스의 이름을 입력해 보세요'),
    ).toBeInTheDocument();
    expect(screen.getByText('자주 묻는 질문')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '바로 채널 추천받기' })).toHaveAttribute(
      'href',
      '/recommend',
    );
  });
});
