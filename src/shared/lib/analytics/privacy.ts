import type { CaptureResult, PostHogConfig } from 'posthog-js';

// 라우트가 추가되면 검토 전까지 목적지 정보를 보내지 않는다.
const staticPath =
  /^\/(?:login|signup(?:\/(?:company|name|occupation|password|terms))?|compare(?:\/result)?|recommend|simulator(?:\/(?:channels|recommendations))?|mypage(?:\/saved-results)?)?$/;
const savedPath = /^\/(compare|recommend|simulator)\/saved\/[^/]+$/;

export function analyticsPath(path: string) {
  const pathname = path.split(/[?#]/, 1)[0].replace(/\/$/, '') || '/';
  if (staticPath.test(pathname)) {
    return pathname;
  }
  const saved = savedPath.exec(pathname);
  if (saved) {
    return `/${saved[1]}/saved/[id]`;
  }
  if (/^\/recommend\/onboarding\/[^/]+$/.test(pathname)) {
    return '/recommend/onboarding/[onboardingId]';
  }
  if (/^\/recommend\/[^/]+$/.test(pathname)) {
    return '/recommend/[id]';
  }
  return '/unknown';
}

export function analyticsUrl(value: string) {
  if (!value) {
    return '';
  }
  try {
    const url = new URL(value, window.location.origin);
    if (!['http:', 'https:'].includes(url.protocol)) {
      return '';
    }
    // 외부 유입은 도메인만 보존한다.
    const own =
      url.origin === window.location.origin || /^(www\.)?chaeso-zip\.com$/.test(url.hostname);
    return own ? url.origin + analyticsPath(url.pathname) : url.origin;
  } catch {
    return '';
  }
}

function cleanProperties(input: Record<string, unknown>) {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === 'string') {
      if (/(?:url|referrer|href|landing_page|location)$/i.test(key)) {
        output[key] = value === '$direct' ? value : analyticsUrl(value);
        continue;
      }
      if (/(?:pathname|path)$/i.test(key)) {
        output[key] = analyticsPath(value);
        continue;
      }
      if (/utm_(?:source|medium|campaign)$/.test(key)) {
        if (/^[a-z0-9_-]{1,40}$/i.test(value)) {
          output[key] = value;
        }
        continue;
      }
    }
    if (
      /elements|inner_?text|(?:title|text|search_keyword|email|service_name|file_name|onboarding_id|result_id|outer_html|inner_html|url_search|url_hash|raw_query)$|utm_|click_id|gclid|fbclid|exception|query_string|\$event_type/i.test(
        key,
      )
    ) {
      continue;
    }
    if (value && typeof value === 'object') {
      if (!Array.isArray(value)) {
        output[key] = cleanProperties(value as Record<string, unknown>);
      } else if (key === 'changed_fields') {
        output[key] = value;
      }
      continue;
    }
    output[key] = value;
  }
  return output;
}

export function sanitizePostHogEvent(event: CaptureResult | null): CaptureResult | null {
  // 녹화 데이터는 SDK가 이미 압축한 rrweb 프레임이다. 아래 녹화 옵션에서 수집 전에 보호한다.
  if (!event || event.event === '$snapshot') {
    return event;
  }
  return {
    ...event,
    properties: cleanProperties(event.properties),
    ...(event.$set && { $set: cleanProperties(event.$set) }),
    ...(event.$set_once && { $set_once: cleanProperties(event.$set_once) }),
  };
}

export const privacyOptions = {
  before_send: sanitizePostHogEvent,
  disable_capture_url_hashes: true,
  mask_all_text: true,
  mask_all_element_attributes: true,
  enable_recording_console_log: false,
  session_recording: {
    maskAllInputs: true,
    maskTextSelector: '*',
    blockSelector:
      'input,textarea,select,[contenteditable],form,[href],[src],[title],[aria-label],[data-private],script,meta',
    recordHeaders: false,
    recordBody: false,
    maskCapturedNetworkRequestFn(request) {
      // 리플레이의 페이지 위치와 네트워크 요청에 같은 필터가 적용된다.
      if (request.initiatorType || request.method || request.entryType) {
        return null;
      }
      return {
        ...request,
        name: analyticsUrl(request.name),
        requestBody: null,
        responseBody: null,
        requestHeaders: undefined,
        responseHeaders: undefined,
      };
    },
  },
} satisfies Partial<PostHogConfig>;
