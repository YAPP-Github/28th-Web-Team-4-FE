import { analyticsPath, analyticsUrl, privacyOptions, sanitizePostHogEvent } from './privacy';

it.each([
  ['/recommend/onboarding/secret?name=private', '/recommend/onboarding/[onboardingId]'],
  ['/recommend/secret', '/recommend/[id]'],
  ['/simulator/saved/secret', '/simulator/saved/[id]'],
  ['/compare/result?channels=secret#private', '/compare/result'],
  ['/signup/name', '/signup/name'],
  ['/arbitrary/secret', '/unknown'],
])('경로 %s를 정규화한다', (path, expected) => {
  expect(analyticsPath(path)).toBe(expected);
});

it('자동 속성과 최초 유입 속성에서도 원문을 제거하고 운영 호스트와 시도 식별자를 보존한다', () => {
  const raw = 'https://chaeso-zip.com/recommend/saved/secret?name=private#secret';
  const properties = {
    $current_url: raw,
    $pathname: '/recommend/saved/secret',
    $host: 'chaeso-zip.com',
    $referrer: 'https://example.org/profile/secret?name=private',
    $elements: [{ text: 'private' }],
    $el_text: 'private',
    $initial_current_url: raw,
    utm_source: 'yapp',
    utm_content: 'private',
    attempt_id: 'uuid',
    service_name_prefilled: true,
  };
  const clean = sanitizePostHogEvent({
    event: 'channel_comparison_started',
    uuid: 'event-id',
    properties: { ...properties, $set: properties, $set_once: properties },
    $set: properties,
    $set_once: properties,
  });
  expect(JSON.stringify(clean)).not.toMatch(/secret|private/);
  expect(clean?.properties).toMatchObject({
    $current_url: 'https://chaeso-zip.com/recommend/saved/[id]',
    $pathname: '/recommend/saved/[id]',
    $host: 'chaeso-zip.com',
    $referrer: 'https://example.org',
    utm_source: 'yapp',
    attempt_id: 'uuid',
    service_name_prefilled: true,
  });
  expect(analyticsUrl('javascript:private')).toBe('');
  expect(sanitizePostHogEvent(null)).toBeNull();
});

it('리플레이가 폼과 텍스트를 보호하고 네트워크와 콘솔 기록을 제한한다', () => {
  const recording = privacyOptions.session_recording;
  expect(recording.maskAllInputs).toBe(true);
  expect(recording.maskTextSelector).toBe('*');
  expect(recording.blockSelector).toContain('input');
  expect(privacyOptions.enable_recording_console_log).toBe(false);
  const data = {
    name: `${location.origin}/compare/saved/secret?name=private`,
    duration: 1,
    startTime: 1,
    entryType: '',
    requestBody: 'private',
    responseBody: 'secret',
    requestHeaders: { Authorization: 'private' },
  };
  expect(recording.maskCapturedNetworkRequestFn({ ...data, initiatorType: 'fetch' })).toBeNull();
  const metadata = recording.maskCapturedNetworkRequestFn(data);
  expect(metadata?.name).toBe(`${location.origin}/compare/saved/[id]`);
  expect(JSON.stringify(metadata)).not.toMatch(/private|secret/);
});
