declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- 전역 Window 선언 병합
  interface Window {
    dataLayer?: unknown[];
  }
}

// gtag.js는 배열과 명령의 Arguments 객체를 구분한다.
export function sendGAEvent(
  ..._args: ['js', Date] | ['config' | 'event', string, Record<string, unknown>]
) {
  // oxlint-disable-next-line eslint/prefer-rest-params -- gtag.js 명령 형식 유지
  window.dataLayer?.push(arguments);
}
