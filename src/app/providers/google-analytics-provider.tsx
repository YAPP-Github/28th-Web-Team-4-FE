'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import Script from 'next/script';

import { getClientAnalyticsConfig } from '@/shared/lib/analytics/analytics-config';
import { sendGAEvent } from '@/shared/lib/analytics/google';
import { analyticsPath, analyticsUrl } from '@/shared/lib/analytics/privacy';

export function GoogleAnalyticsProvider() {
  const { enabled, debug } = getClientAnalyticsConfig();
  const id = enabled ? process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID : undefined;
  const pathname = usePathname();
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (!id || !pathname || previous.current === pathname) {
      return;
    }
    const page = {
      page_location: analyticsUrl(window.location.href),
      page_title: analyticsPath(pathname),
      page_referrer: analyticsUrl(previous.current ?? document.referrer),
    };
    try {
      if (previous.current === null) {
        window.dataLayer ??= [];
        sendGAEvent('js', new Date());
      }
      sendGAEvent('config', id, {
        ...page,
        send_page_view: false,
        ...(debug && { debug_mode: true }),
        update: previous.current !== null,
      });
      sendGAEvent('event', 'page_view', page);
      previous.current = pathname;
    } catch {
      // GA 초기화 실패가 화면 렌더링과 PostHog를 막지 않도록 한다.
    }
  }, [debug, id, pathname]);

  if (!id) {
    return null;
  }
  return (
    <Script
      id="ga4"
      src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`}
      referrerPolicy="no-referrer"
    />
  );
}
