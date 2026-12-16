'use client';

import { useQueryClient } from '@tanstack/react-query';
import NextLink from 'next/link';
import { Button as SharedButton, type ButtonProps } from '@/shared/ui/button';
import {
  cloneElement,
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type MouseEventHandler,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type RefCallback,
} from 'react';
import { captureAnalyticsEvent } from './capture';
import type {
  AnalyticsEvent,
  AnalyticsEventKey,
  AnalyticsEventProperties,
  AnalyticsScopeProperties,
} from './events';

const ScopeContext = createContext<AnalyticsScopeProperties | null>(null);

type ScreenProps = {
  name: NonNullable<AnalyticsScopeProperties['screen']>;
  entryPoint: AnalyticsScopeProperties['entry_point'];
  isLoggedIn: boolean;
  children: ReactNode;
};

// 화면은 컨텍스트만 제공한다. 페이지뷰와 실제 콘텐츠 노출은 별도로 기록한다.
function Screen({ name, entryPoint, isLoggedIn, children }: ScreenProps) {
  return (
    <ScopeContext value={{ screen: name, entry_point: entryPoint, is_logged_in: isLoggedIn }}>
      {children}
    </ScopeContext>
  );
}

function useScope() {
  const scope = use(ScopeContext);
  if (!scope) {
    throw new Error('Analytics.Screen 안에서 사용하세요.');
  }
  return scope;
}

type ScopeProps = Partial<Pick<ScreenProps, 'entryPoint' | 'isLoggedIn'>> & {
  section?: AnalyticsScopeProperties['section'];
  children: ReactNode;
};

function Scope({ entryPoint, section, isLoggedIn, children }: ScopeProps) {
  const parent = useScope();
  const value = {
    ...parent,
    entry_point: entryPoint ?? parent.entry_point,
    is_logged_in: isLoggedIn ?? parent.is_logged_in,
    section: section ?? parent.section,
  };
  return <ScopeContext value={value}>{children}</ScopeContext>;
}

// 비교 시도는 도메인 전용 수집기가 담당한다. 일반 화면 진입점으로 덮어쓰지 않는다.
type ScopedKey = Exclude<
  AnalyticsEventKey,
  | 'channel_comparison_started'
  | 'channel_comparison_feedback_shown'
  | 'channel_comparison_route_entered'
  | 'channel_comparison_rendered'
  | 'channel_comparison_failed'
>;
type ClickKey =
  | 'comparison_filter_apply'
  | 'simulation_filter_open'
  | 'onboarding_performance_skip'
  | 'saved_result_open'
  | 'saved_result_list_expand';
type ViewKey =
  | 'onboarding_step_view'
  | 'recommendation_view'
  | 'channel_detail_view'
  | 'channel_detail_tab_view'
  | 'comparison_metric_view'
  | 'saved_result_view'
  | 'saved_results_tab_view';
type Input<K extends ScopedKey> = Omit<AnalyticsEventProperties<K>, keyof AnalyticsScopeProperties>;
type ExactInput<K extends ScopedKey, P> = P & Record<Exclude<keyof P, keyof Input<K>>, never>;

export function useAnalytics() {
  const client = useQueryClient();
  const context = useScope();
  return function track<K extends ScopedKey, P extends Input<NoInfer<K>>>(
    name: K,
    properties: ExactInput<K, P>,
  ) {
    // 호출부가 제공한 고유 속성과 컨텍스트를 합치면 원래 이벤트 계약이 된다.
    captureAnalyticsEvent(client, {
      name,
      properties: { ...properties, ...context },
    } as AnalyticsEvent);
  };
}

type Interaction<K extends ScopedKey, P> = { event: K; properties: ExactInput<K, P> };

const trackedClicks = new WeakMap<object, Set<ClickKey>>();

function Click<K extends ClickKey, P extends Input<NoInfer<K>>>({
  event,
  properties,
  children,
}: Interaction<K, P> & { children: ReactElement<{ onClick?: MouseEventHandler<HTMLElement> }> }) {
  const track = useAnalytics();
  const onClick: MouseEventHandler<HTMLElement> = (e) => {
    children.props.onClick?.(e);
    const nativeEvent = e.nativeEvent;
    const tracked = trackedClicks.get(nativeEvent) ?? new Set<ClickKey>();
    if (!tracked.has(event)) {
      tracked.add(event);
      trackedClicks.set(nativeEvent, tracked);
      track<K, P>(event, properties);
    }
  };
  return cloneElement(children, { onClick });
}

/** 기존 공유 버튼 props를 그대로 전달하고 클릭만 기록한다. */
function AnalyticsButton<K extends ClickKey, P extends Input<NoInfer<K>>>(
  props: Interaction<K, P> & ButtonProps,
) {
  const { event, properties, ...buttonProps } = props;
  return (
    <Click event={event} properties={properties}>
      <SharedButton {...(buttonProps as ButtonProps)} />
    </Click>
  );
}

/** Next Link의 prefetch와 이동 동작을 보존한다. */
function AnalyticsLink<K extends ClickKey, P extends Input<NoInfer<K>>>(
  props: Interaction<K, P> & ComponentProps<typeof NextLink>,
) {
  const { event, properties, ...linkProps } = props;
  return (
    <Click event={event} properties={properties}>
      <NextLink {...linkProps} />
    </Click>
  );
}

type ViewProps<K extends ViewKey, P> = Interaction<K, P> & {
  children: (ref: RefCallback<Element>) => ReactElement;
  /** 콘텐츠 교체 시에만 바꾼다. 분석 속성으로 전송하지 않는다. */
  viewKey?: string | number;
};

function View<K extends ViewKey, P extends Input<NoInfer<K>>>({
  event,
  properties,
  viewKey,
  children,
}: ViewProps<K, P>) {
  const [target, setTarget] = useState<Element | null>(null);
  const track = useAnalytics();
  const { screen } = useScope();
  const sent = useRef(false);
  const report = useEffectEvent(() => track<K, P>(event, properties));

  useEffect(() => {
    sent.current = false;
  }, [screen, event, viewKey]);

  useEffect(() => {
    if (!target || sent.current || typeof IntersectionObserver === 'undefined') {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observer: IntersectionObserver | undefined;

    function stop() {
      clearTimeout(timer);
      timer = undefined;
      observer?.disconnect();
      observer = undefined;
    }
    function observe() {
      stop();
      if (!target || document.visibilityState !== 'visible' || sent.current) {
        return;
      }
      observer = new IntersectionObserver(
        (entries, source) => {
          if (source !== observer || document.visibilityState !== 'visible') {
            return;
          }
          for (const entry of entries) {
            if (!entry.isIntersecting || entry.intersectionRatio < 0.5) {
              clearTimeout(timer);
              timer = undefined;
            } else {
              timer ??= setTimeout(() => {
                if (document.visibilityState === 'visible' && !sent.current) {
                  sent.current = true;
                  stop();
                  report();
                }
              }, 500);
            }
          }
        },
        { threshold: 0.5 },
      );
      observer.observe(target);
    }
    observe();
    document.addEventListener('visibilitychange', observe);
    return () => {
      document.removeEventListener('visibilitychange', observe);
      stop();
    };
  }, [target, screen, event, viewKey]);

  return children(setTarget);
}

export const Analytics = {
  Screen,
  Scope,
  Click,
  View,
  Button: AnalyticsButton,
  Link: AnalyticsLink,
} as const;
