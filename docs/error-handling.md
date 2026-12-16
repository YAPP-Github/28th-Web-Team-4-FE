# API와 도메인 오류 처리

[CHA-216](https://linear.app/chaesozip/issue/CHA-216)에서 공통 계약 변경을 조율한다. [A · CHA-217](https://linear.app/chaesozip/issue/CHA-217)은 HTTP 실패, 원인 조회, 진단 타입을 제공한다. 아래 B·C·D 항목은 후속 구현 기준이다.

## A에서 제공하는 계약

[ApiError와 조회 함수](../src/shared/api/api-error.ts)를 사용한다. HTTP 실패에는 응답 상태와 본문을, 성공 응답 처리 실패에는 원래 예외와 해당 응답의 상태를 유지한다.

| 상황 | 호출자가 받는 값 | 상태 조회 |
| --- | --- | --- |
| SDK 또는 직접 fetch의 HTTP 실패 | `ApiError` | 실제 HTTP 상태 |
| 성공 응답의 JSON 파싱 실패 | 원래 `SyntaxError` | 예를 들어 200 |
| SDK 응답 변환 실패 | 원래 예외 | 실제 HTTP 상태 |
| 네트워크 실패·요청 취소 | 원래 예외 | 응답이 없으면 `undefined` |

- SDK는 `throwOnError: true`에서 예외를 던지고, 기본 모드에서는 `result.error`로 반환한다. 생성된 타입은 서버 명세를 따르므로 런타임에서는 `unknown`을 받는 조회 함수를 사용한다.
- [인터셉터](../src/shared/api/api-error-interceptor.ts)는 브라우저 시작 시점, 서버 사전 조회용 QueryClient 생성 시점, BFF의 공통 라우트 유틸 초기화 시점에 등록한다. 같은 클라이언트에서는 한 번만 설치한다. 새 독립 실행 경로에서 기본 SDK를 직접 사용한다면 첫 요청 전에 `registerApiErrorInterceptor()`를 호출한다.
- 직접 fetch에는 [ensureResponseOk와 parseJsonResponse](../src/shared/api/response.ts)를 사용한다. 본문이 없는 성공 응답에는 `ensureResponseOk`를 사용한다. JSON이 아닌 실패 응답도 상태를 보존한다. 이때 직접 fetch의 `body`는 `undefined`이고 SDK는 수신한 텍스트를 전달할 수 있다.
- `ApiError`는 `status`, `statusText`, `body`, `error`를 읽기 전용으로 제공한다. `error`는 본문 안의 서버 오류다. BFF는 `body`를 검증해 유효하면 원래 JSON만 전달하고 형식이 다르면 기존 `BFF-002` 응답을 사용한다. 원문은 로그나 진단 속성에 넣지 않는다.

### 원인 조회

`getApiErrorCode`와 `getApiErrorMessage`는 기존 서버 오류 객체와 `ApiError`를 모두 읽는다. `getErrorStatus`는 API 처리 시 연결한 상태 또는 숫자형 `status`를 찾는다. 세 함수 모두 바깥 예외부터 `Error.cause`를 따라 첫 유효한 값을 찾고 같은 객체를 다시 만나면 멈춘다.

```ts
import { ApiError, getApiErrorCode, getApiErrorMessage, getErrorStatus } from '@/shared/api/api-error';

const cause = new ApiError(
  { status: 422, statusText: 'Unprocessable Entity' },
  { error: { code: 'EXAMPLE-001', message: '입력값을 확인해 주세요.' } },
);
const failure = new Error('제출 실패', { cause });

getErrorStatus(failure); // 422
getApiErrorCode(failure); // 'EXAMPLE-001'
getApiErrorMessage(failure, '다시 시도해 주세요.'); // '입력값을 확인해 주세요.'
```

## C·D에서 사용할 도메인 오류

[공통 진단 타입](../src/shared/lib/error-diagnostics.ts)의 `DomainError`를 구현하고 `Error`를 직접 상속한다. 도메인 클래스는 해당 기능의 model에 둔다. 화면에서 복구 행동이나 실패 단계를 판단할 때 사용하며 Sentry SDK에 의존하지 않는다.

| 속성 | 작성 기준 |
| --- | --- |
| `name` | 빌드 후에도 식별할 수 있도록 클래스 이름을 명시한다. |
| `domain`, `operation` | 기능과 작업을 고정 문자열로 표현한다. |
| `code` | 기능별 문자열 유니온으로 제한한다. 서버 업무 코드는 `getApiErrorCode`로 별도 조회한다. |
| `stage` | 여러 단계가 있는 작업에서만 제공한다. |
| `cause` | 원인이 있을 때 `super(message, { cause })`로 원래 예외를 보존한다. |

- [C · CHA-219](https://linear.app/chaesozip/issue/CHA-219)에서 로그인 수단, Google 인증, 인증 코드, 세션 응답을 검증한다. `AUTH-002`, `AUTH-007` 분기와 세션 복구를 유지한다.
- [D · CHA-220](https://linear.app/chaesozip/issue/CHA-220)에서 `file_read`, `presign`, `upload`, `submit` 단계를 구분한다. 실패 단계 조회 함수와 `ONB-007` 자동 복구를 유지한다.

## B에서 사용할 Sentry 정책

[B · CHA-218](https://linear.app/chaesozip/issue/CHA-218)에서 아래 전송 정책을 적용한다. A 단계에서는 기존 브라우저 Query 최종 5xx 보고, 경계의 중복 방지와 재시도 설정을 유지한다.

- API 오류 정규화 후 원본 예외에 `WeakMap`으로 `ApiDiagnostic`을 연결한다. 종류는 `http`, `response_validation`, `request_validation`, `request`로 제한한다. 요청 메서드와 경로 템플릿을 사용한다. 상태를 알 수 없으면 생략한다.
- 진단 태그는 `domain`, `operation`, `stage`, `error_code`, `error_kind`, `api_method`, `api_endpoint`, `http_status`다. 검증 정보에는 전체 개수와 최대 10개의 코드·필드 경로만 남긴다.
- HTTP·응답 검증 실패는 종류, 메서드, 경로 템플릿, 상태로 묶는다. 도메인 내부 오류는 도메인, 작업, 코드로 구별한다. 일반 JS 예외는 기본 그룹화를 유지한다.
- 5xx, 명시적인 응답 형식 오류와 내부 로직 오류, 예상하지 못한 렌더링 오류를 보고한다. 예상된 업무 실패, 사용자 입력 오류, 일반 네트워크 실패, 타임아웃과 취소는 제외한다. 재시도가 끝나면 동일 실패를 한 번 보고한다.
- 원인 체인과 breadcrumb에서도 본문, 헤더, 이메일, 파일명, 토큰, 서명 URL, 동적 ID, Query key와 입력값을 제거한다. 기존 스택과 소스맵 식별 정보는 보존한다.

[CHA-203](https://linear.app/chaesozip/issue/CHA-203)의 개인정보 보호 기준과 [CHA-215](https://linear.app/chaesozip/issue/CHA-215)의 제품 분석용 오류 분류를 유지한다. Sentry의 진단 코드를 분석 이벤트에 복사하지 않는다.
