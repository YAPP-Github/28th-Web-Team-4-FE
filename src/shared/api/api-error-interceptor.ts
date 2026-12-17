/** 생성 SDK의 HTTP 오류 계약을 모니터링 초기화와 독립적으로 설치한다. */
import { markApiClientError } from './api-error';
import { client } from './generated/client.gen';

/** 같은 SDK 인스턴스를 쓰는 여러 진입점에서 호출해도 한 번만 등록한다. */
export function registerApiErrorInterceptor(): void {
  const { error } = client.interceptors;
  if (!error.exists(markApiClientError)) {
    error.use(markApiClientError);
  }
}
