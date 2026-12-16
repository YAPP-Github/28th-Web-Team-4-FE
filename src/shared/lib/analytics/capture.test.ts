import { QueryClient } from '@tanstack/react-query';
import { captureAnalyticsEvent, configureAnalyticsCapture, type AnalyticsCapture } from './capture';

const event = {
  name: 'channel_comparison_started',
  properties: { selected_channel_count: 3 },
} as const;

it('같은 QueryClient에 마지막으로 등록한 수집기만 사용하고 해제한다', () => {
  const client = new QueryClient();
  const first = vi.fn<AnalyticsCapture>();
  const second = vi.fn<AnalyticsCapture>();
  const disconnectFirst = configureAnalyticsCapture(client, first);
  const disconnectSecond = configureAnalyticsCapture(client, second);
  disconnectFirst();
  captureAnalyticsEvent(new QueryClient(), event);
  captureAnalyticsEvent(client, event);
  disconnectSecond();
  captureAnalyticsEvent(client, event);
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledExactlyOnceWith(event);
});

it('수집기가 실패해도 호출자에게 예외를 전파하지 않는다', () => {
  const client = new QueryClient();
  configureAnalyticsCapture(client, () => {
    throw new Error('offline');
  });
  expect(() => captureAnalyticsEvent(client, event)).not.toThrow();
});

it('수집기에서도 이벤트 종류와 허용 속성을 검사한다', () => {
  const client = new QueryClient();
  const invalidCalls = () => {
    const properties = { selected_channel_count: 3, email: 'test@example.com' };
    // @ts-expect-error 변수에 포함된 미등록 속성도 거부한다.
    captureAnalyticsEvent(client, { name: 'channel_comparison_started', properties });
    // @ts-expect-error 시도 ID만 있는 불완전한 비교 시작은 허용하지 않는다.
    captureAnalyticsEvent(client, {
      name: 'channel_comparison_started',
      properties: { attempt_id: 'id', selected_channel_count: 3 },
    });
  };
  expect(invalidCalls).toBeTypeOf('function');
});
