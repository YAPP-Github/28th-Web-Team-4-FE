import { StrictMode } from 'react';
import { render, screen } from '@testing-library/react';
import { GoogleAnalyticsProvider } from './google-analytics-provider';

vi.mock('next/navigation', () => ({ usePathname: () => window.location.pathname }));
vi.mock('next/script', () => ({
  default: ({ src }: { src: string }) => <div data-testid="ga">{src}</div>,
}));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_ANALYTICS_ENVIRONMENT', 'staging');
  vi.stubEnv('NEXT_PUBLIC_ANALYTICS_DEBUG', 'true');
  vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'G-TEST');
  window.history.replaceState(null, '', '/recommend/secret?serviceName=private#secret');
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
  delete window.dataLayer;
  vi.unstubAllEnvs();
});

it('첫 진입과 SPA 전환에서 정제한 경로만 한 번씩 전송한다', () => {
  const view = () => (
    <StrictMode>
      <GoogleAnalyticsProvider />
    </StrictMode>
  );
  const { rerender } = render(view());
  expect(screen.getByTestId('ga').textContent).toContain('id=G-TEST');
  window.history.replaceState(null, '', '/recommend/secret?different=private');
  rerender(view());
  window.history.replaceState(null, '', '/compare/saved/secret?input=private');
  rerender(view());
  const commands = window.dataLayer?.map((command) => Array.from(command as IArguments));
  expect(commands).toEqual([
    ['js', expect.any(Date)],
    ['config', 'G-TEST', expect.objectContaining({ send_page_view: false, debug_mode: true })],
    [
      'event',
      'page_view',
      expect.objectContaining({ page_location: `${location.origin}/recommend/[id]` }),
    ],
    ['config', 'G-TEST', expect.objectContaining({ send_page_view: false, update: true })],
    [
      'event',
      'page_view',
      expect.objectContaining({
        page_location: `${location.origin}/compare/saved/[id]`,
        page_referrer: `${location.origin}/recommend/[id]`,
      }),
    ],
  ]);
  expect(JSON.stringify(commands)).not.toMatch(/secret|private/);
});

it.each(['NEXT_PUBLIC_ANALYTICS_ENVIRONMENT', 'NEXT_PUBLIC_GA_MEASUREMENT_ID'])(
  '%s 누락 시 GA를 초기화하지 않는다',
  (key) => {
    vi.stubEnv(key, undefined);
    render(<GoogleAnalyticsProvider />);
    expect(screen.queryByTestId('ga')).toBeNull();
    expect(window.dataLayer).toBeUndefined();
  },
);
