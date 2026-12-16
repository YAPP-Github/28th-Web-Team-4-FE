// SDK의 내부 상태는 초기화 중 예외가 발생해도 true일 수 있어 직접 관리한다.
export let posthogReady = false;

export function setPostHogReady(ready: boolean) {
  posthogReady = ready;
}
