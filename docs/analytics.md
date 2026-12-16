# 제품 분석 이벤트

제품 행동 이벤트의 이름과 발생 조건은 `src/shared/lib/analytics/events.ts`를 단일 소스로 사용한다. 클라이언트 이벤트는 프로덕션에서만 `trackClientEvent`를 통해 전송한다. 비교 전환 5개는 도메인에서 생성한 이벤트를 앱이 등록한 수집기에 전달한다. 그 외의 클라이언트 이벤트는 기존처럼 PostHog와 GA4에 같은 이름과 속성으로 보낸다.

분석 SDK 오류는 제품 흐름에 영향을 주지 않도록 도구별로 격리한다. 이메일, 서비스명, 사용자 입력값 등 식별 가능하거나 자유 형식인 값은 이벤트 속성으로 보내지 않는다.

## 이벤트 카탈로그

| 이벤트 | 발생 조건 | 속성 | 전송 대상 |
| --- | --- | --- | --- |
| `recommend_onboarding_completed` | 추천 온보딩 제출 API 성공 | `service_name_prefilled: boolean` | PostHog, GA4 |
| `simulator_run_started` | 유효한 채널 선택을 마치고 시뮬레이션 결과로 이동 | `selected_channel_count: number` | PostHog, GA4 |
| `channel_comparison_started` | 채널 3개 선택 후 첫 비교 클릭 | 공통 속성, `selected_channel_count: number` | PostHog, GA4(선택 개수만) |
| `channel_comparison_route_entered` | 대상과 일치하는 결과 페이지 커밋 | 공통 속성 | PostHog |
| `channel_comparison_feedback_shown` | 첫 로딩·카드·오류 화면 표시 | 공통 속성 | PostHog |
| `channel_comparison_rendered` | 선택한 3개 카드 표시 완료 | 공통 속성, `repeated_click: boolean` | PostHog |
| `channel_comparison_failed` | 실패, 취소 또는 시간 초과 | 공통 속성, `repeated_click: boolean`, `failure_reason` | PostHog |
| `recommendation_result_saved` | 추천 결과 저장 API 성공 | `onboarding_migrated: boolean` | PostHog, GA4 |
| `simulation_result_saved` | 시뮬레이션 결과 저장 API 성공 | `channel_count: number` | PostHog, GA4 |
| `channel_comparison_result_saved` | 채널 비교 결과 저장 API 성공 | `channel_count: number`, `save_source: 'service_name' \| 'onboarding'` | PostHog, GA4 |

시작 이벤트는 입력 검증을 통과한 뒤 결과 화면으로 이동할 때 한 번 기록한다. 저장 이벤트는 API의 성공 콜백에서만 기록하므로 실패한 저장은 집계하지 않는다.

공개 헬스체크는 외부 분석 호출 없이 200을 반환하고 내부 ECS 헬스체크는 204를 반환한다. 서버 SDK와 `health_check_requested` 전송을 제거했다. 브라우저는 기존 `/ingest` 프록시를 사용한다.

## 채널 비교 전환

[CHA-196](https://linear.app/chaesozip/issue/CHA-196)에서 [채널 비교 전환 성능 대시보드](https://us.posthog.com/project/497395/dashboard/2513598)의 기존 차트 16개에 맞춰 기록한다. 비교 결과 저장은 별도 이벤트다.

| PostHog 공통 속성 | 의미 |
| --- | --- |
| `attempt_id` | 유효한 클릭마다 시작한 시도를 식별하는 무작위 UUID. 같은 전환의 모든 이벤트에서 공유한다. |
| `entry_point` | 전체 비교는 `compare`, 일반·저장된 추천 결과는 `recommend` |
| `variant` | 최초 배포는 `before`. 후속 배포에서 실제 변경에 맞춰 `feedback`, `skeleton`, `route_prefetch`, `after`로 변경한다. |
| `duration_ms` | 첫 클릭 핸들러 진입 시점부터 `performance.now()`로 계산한 누적 밀리초. 숫자로 반올림하며 시작 값은 0이다. |

### 측정 시점과 종료

- `before`에서는 같은 대상의 연타에도 기존 이동 호출을 유지한다. 최초 시각과 UUID는 유지하고 종료 이벤트에 `repeated_click=true`를 보낸다. 반복 입력과 중복 네트워크 요청은 별개다.
- 유효한 결과 화면의 커밋에서 라우트 진입을 기록한다. 첫 피드백과 완료는 커밋 이후 첫 `requestAnimationFrame` 시각으로 근사한다. 실제 픽셀 표시 시각과 차이가 날 수 있다. 빈 fallback과 채널 변경 중 이전 데이터는 완료로 세지 않는다.
- 로딩 없이 카드가 바로 표시되면 첫 피드백과 완료를 같은 시각에 기록한다.
- 각 시도는 `rendered` 또는 `failed`로 한 번만 종료한다. 다음 비교 클릭에는 새 UUID를 부여한다. 직접 진입, 새로고침 후 복원, 저장된 비교 상세, 결과 내부 채널 교체와 단순 API 재조회는 새 시도를 만들지 않는다.
- 계측에는 시간 제한을 두지 않는다. 30초를 넘긴 성공도 실제 표시 시간으로 집계하며, 지연 기준은 PostHog에서 duration_ms로 분석한다. 완료·실패·이탈 신호가 없는 시도는 미완료로 남는다.

| `failure_reason` | 판정 |
| --- | --- |
| `cancelled` | 뒤로 가기, 다른 화면 이동, 진행 중 대상 교체 또는 `pagehide`. 단순 탭 전환은 제외한다. |
| `api_error` | 타임아웃을 제외한 기존 쿼리 재시도 종료 후 최종 오류 또는 요청한 세 카드를 구성할 수 없는 결과 |
| `navigation_error` | 라우터 호출 예외 또는 비교 결과 라우트 오류 경계 진입 |
| `timeout` | 재시도 종료 후 최종 요청이 HTTP 408·504 또는 TimeoutError로 실패한 경우 |

### 구현과 확인

`features/channel-comparison/model/analytics.ts`에서 허용 속성만 추출한다. 내부 쿼리 키, 채널·온보딩·사용자 ID, URL, 입력값, 원문 오류는 커스텀 속성으로 전송하지 않는다. UUID 생성에 실패하면 상세 이벤트를 생략한다. Sentry에서는 기존 자동 라우팅 트레이스를 사용하며 비교 전용 속성을 추가하지 않는다.

`node --run test:e2e:comparison-analytics`로 Chromium에서 검증한다. Doppler dev 설정과 3000~3004 중 빈 포트를 사용한다. 로컬 모의 API가 추천 서버 prefetch와 비교 조회를 처리한다. 개발 서버에서 테스트 실행 플래그가 설정된 경우에만 Playwright 수집기를 연결하고 외부 분석 요청을 차단한다. 이 결과는 운영 성능 표본에 포함하지 않는다.

[CHA-197](https://linear.app/chaesozip/issue/CHA-197)에서 배포 시각(UTC·한국 시간)과 커밋 SHA를 남기고 다음을 확인한다.

1. 배포일에 `chaeso-zip.com`과 `www.chaeso-zip.com`의 Live events에서 두 진입점의 UUID, 이벤트 순서, 속성 타입과 종료 중복을 대조한다.
2. 하루 뒤 진입점·단계·기기·브라우저 필터와 P50/P90/P95를 확인한다. 시작 건수 차트는 이벤트 수를 세며 비율 차트는 시작이 있는 고유 UUID를 분모로 쓴다. 취소는 실패율의 분자에서 제외한다.
3. 3일 뒤 미완료 시도와 일별 표본을 확인한다. 브라우저 강제 종료, 전송 누락 또는 조회 기간 경계 때문에 종료 이벤트가 없을 수 있다. 7일 기준으로 집계하고 표본이 부족하면 가능한 범위에서 14일까지 확장한다. 빈 차트의 0은 측정값으로 해석하지 않는다.

## 환경 변수

환경 변수와 시크릿은 Doppler에서 관리한다.

| 변수 | 용도 |
| --- | --- |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` | PostHog 프로젝트 토큰 |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | GA4 측정 ID |

## 콘솔 설정

### PostHog

이벤트를 미리 등록할 필요는 없다. 배포 후 Live events에서 수신을 확인하고 다음 퍼널을 대시보드에 추가한다.

1. `recommend_onboarding_completed` → `recommendation_result_saved`
2. `simulator_run_started` → `simulation_result_saved`
3. `channel_comparison_started` → `channel_comparison_result_saved`

### GA4

배포 후 Realtime 또는 DebugView에서 이벤트 수신을 먼저 확인한다. 이벤트 속성을 보고서와 탐색에서 사용하려면 다음 Custom definitions를 등록한다.

- 이벤트 범위 측정기준: `service_name_prefilled`, `onboarding_migrated`, `save_source`
- 맞춤 측정항목: `selected_channel_count`, `channel_count`

비즈니스 핵심 행동으로 사용할 경우 `recommend_onboarding_completed`와 세 종류의 결과 저장 이벤트를 Key event로 지정한다. 시작 이벤트는 퍼널의 진입 단계로 사용하고 Key event로 지정하지 않는다.

## 변경 규칙

- 이벤트 이름을 직접 문자열로 사용하지 않고 `ANALYTICS_EVENTS`에 먼저 추가한다.
- 이벤트를 추가하거나 속성을 바꾸면 이 문서의 카탈로그와 콘솔 설정을 함께 갱신한다.
- 저장 이벤트는 성공 콜백에서만 호출한다.
- 시도별 무작위 UUID를 제외한 고유 ID, 이메일, 서비스명, 검색어, 자유 형식 입력값을 속성에 포함하지 않는다.
