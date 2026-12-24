# API와 도메인 오류 처리

[CHA-216](https://linear.app/chaesozip/issue/CHA-216)에서 공통 계약 변경을 조율한다. [A · CHA-217](https://linear.app/chaesozip/issue/CHA-217)은 HTTP 실패 처리와 원인 보존 규칙을 제공한다. 인증과 그 밖의 온보딩 오류는 후속 적용 대상이다.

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

### 도메인 오류 변환과 원인 보존

`getApiErrorCode`, `getApiErrorMessage`, `getErrorStatus`는 전달받은 객체의 필드만 읽는다. 도메인 오류로 변환할 때 factory에서 필요한 상태와 업무 코드·메시지를 새 객체에 복사한다. 원본 예외 자체는 `cause`로 전달해 원본 스택과 그 하위 원인을 보존한다.

추천 온보딩의 `createOnboardingUploadError(error)`가 이 계약의 예시다. `getOnboardingFailureStage`와 기존 화면 메시지는 유지한다. 데이터가 없는 경우 상태와 서버 코드는 `undefined`다. 오류 코드와 메시지는 화면 처리용이며 Sentry 진단 정보에 응답 본문을 추가하지 않는다.

Sentry는 원인 체인을 읽어 예외와 스택을 표시한다. 앱은 현재 예외와 바로 아래의 `cause`에서만 API 진단과 네트워크 실패 여부를 확인한다. 화면 복구용 API 정보 조회는 cause를 자동으로 순회하지 않는다.

### 화면 문구

`getApiErrorMessage`는 [코드별 화면 문구](../src/shared/api/api-error-messages.ts), 서버 메시지, 호출자가 넘긴 기본 문구 순으로 반환한다. 사용자에게 보이는 오류 문구는 "~어요"로 끝낸다. 서버 메시지에 붙는 내부 ID도 화면에 노출하지 않도록 코드별 문구로 대체한다.

## C·D에서 사용할 도메인 오류

도메인 에러 클래스는 `Error`를 직접 상속한다. 도메인 클래스는 해당 기능의 model에 둔다. 화면에서 복구 행동이나 실패 단계를 판단할 때 사용하며 Sentry SDK에 의존하지 않는다.

| 속성 | 작성 기준 |
| --- | --- |
| `name` | 빌드 후에도 식별할 수 있도록 클래스 이름을 명시한다. |
| `domain`, `operation` | 기능과 작업을 고정 문자열로 표현한다. |
| `code` | 기능별 문자열 유니온으로 제한한다. 서버 업무 코드는 `getApiErrorCode`로 별도 조회한다. |
| `stage` | 여러 단계가 있는 작업에서만 제공한다. |
| `cause` | 원인이 있을 때 `super(message, { cause: error })`로 원래 예외를 보존한다. factory에서 복구에 필요한 API 정보를 직접 복사한다. |

- [C · CHA-219](https://linear.app/chaesozip/issue/CHA-219)에서 로그인 수단, Google 인증, 인증 코드, 세션 응답을 검증한다. `AUTH-002`, `AUTH-007` 분기와 세션 복구를 유지한다.
- [D · CHA-220](https://linear.app/chaesozip/issue/CHA-220)에서 `file_read`, `presign`, `upload`, `submit` 단계를 구분한다. 실패 단계 조회 함수와 `ONB-007` 자동 복구를 유지한다.

## Sentry 오류 보고

[Query 보고 함수](../src/shared/lib/sentry/error-reporting.ts)는 브라우저에서 재시도를 마친 HTTP 5xx, 응답 파싱·검증 실패, 명시적인 도메인 오류를 수집한다. SDK가 요청을 보내기 전 발생한 Zod 검증 실패는 제외한다. 같은 예외나 직접 원인을 공유하는 작업 오류는 한 번만 보고한다. 재시도에서 새로 실패하면 새 예외를 생성한다.

[공통 설정](../src/shared/lib/sentry/policy.ts)의 `beforeSend`가 4xx, 요청 취소와 알려진 네트워크 실패를 거르고 다음 태그를 붙인다. 그룹화와 원인별 스택 표시는 Sentry 기본 동작을 사용한다.

| 확인할 내용 | 예시 |
| --- | --- |
| 실패한 생성 SDK 요청 | `api_method=GET`, `api_endpoint=/api/v1/channels/{id}` |
| HTTP 실패 | `error_kind=http`, `http_status=503` |
| 성공 응답의 JSON 파싱 실패 | `error_kind=response_validation`, `http_status=200` |
| 도메인 작업과 단계 | `domain=recommend-onboarding`, `operation=performance-file-upload`, `stage=upload`, `error_code=UPLOAD_FAILED` |

생성 SDK는 경로 변수와 쿼리를 적용하기 전의 `options.url`을 전달한다. 인터셉터는 기존 상태 저장소에 템플릿과 메서드만 더한다. 직접 fetch는 경로 템플릿이 없어 API 태그를 추측하지 않는다. 요청 순서는 breadcrumb에서 확인한다. 여러 요청이 동시에 진행될 수 있으므로 마지막 breadcrumb를 실패한 API로 단정하지 않는다.

브라우저, Node, Edge에서 Sentry SDK의 기본 수집 설정을 사용한다. 앱의 `beforeSend`는 전송 여부와 검색용 태그만 결정한다. 오류 메시지, 요청 정보, breadcrumb, 스택은 SDK가 만든 그대로 전달한다.

### 배포 후 확인과 재발 방지

1. 릴리스와 `api_endpoint`별로 새 5xx와 `error_kind:response_validation`을 확인한다. 응답 검증 오류가 늘었다면 해당 API의 실제 응답 형식과 클라이언트 스키마를 대조한다.
2. 원본 스택과 직전 화면 전환, 요청 순서를 확인한다. 요청 ID가 있으면 서버 로그와 대조한다. 장애를 재현한 입력은 민감값을 제거해 테스트로 남긴다.
3. 한 이슈에 다른 장애가 섞이거나 대응할 수 없는 알림이 반복될 때만 그룹화·필터·알림 기준을 조정한다.

[우아한형제들](https://techblog.woowahan.com/21604/)의 API별 식별, [카카오페이](https://tech.kakaopay.com/post/frontend-sentry-monitoring/)의 작업별 정보 추가, [Trust Bank](https://tech.trustbank.co.jp/entry/2022/04/22/170120)의 실제 빈도에 근거한 필터링을 참고했다.

[CHA-203](https://linear.app/chaesozip/issue/CHA-203)의 개인정보 보호 기준과 [CHA-215](https://linear.app/chaesozip/issue/CHA-215)의 제품 분석용 오류 분류를 유지한다.
