# 제품 분석 이벤트

제품 행동 이벤트의 속성 타입과 전송 대상은 `src/shared/lib/analytics/events.ts`의 `AnalyticsEventMap`, `ANALYTICS_EVENT_REGISTRY`에서 관리한다. 호출부는 `trackClientEvent`를 사용하며, registry가 PostHog·GA4 전송 여부와 실제 전송 이름을 결정한다.

비교 전환 5종은 QueryClient별 수집기를 거쳐 같은 전송 함수를 사용한다. GA4 비교 시작에는 선택 개수만 보낸다. 그 외 전송에는 tracker가 `event_version`, `environment`, `feature_area`를 추가한다. `entry_point`, `is_logged_in`은 선택적 공통 속성이며, 개별 이벤트 계약에서 필수로 지정한 경우에는 반드시 전달한다.

분석 SDK 오류는 제품 흐름에 영향을 주지 않도록 도구별로 격리한다. 이메일, 서비스명, 사용자 입력값 등 식별 가능하거나 자유 형식인 값은 이벤트 속성으로 보내지 않는다.

## 현재 화면에 적용된 이벤트

| 이벤트 | 발생 조건 | 속성 | 전송 대상 |
| --- | --- | --- | --- |
| `recommend_onboarding_completed` | 추천 온보딩 제출 API 성공 | `service_name_prefilled: boolean` | PostHog, GA4 |
| `simulator_run_started` | 유효한 채널 선택을 마치고 시뮬레이션 결과로 이동 | `selected_channel_count: number` | PostHog, GA4 |
| `channel_comparison_started` | 채널 3개 선택 후 첫 비교 클릭 | 공통 속성, `selected_channel_count: number` | PostHog, GA4(선택 개수만) |
| `channel_comparison_route_entered` | 대상과 일치하는 결과 페이지 커밋 | 공통 속성 | PostHog |
| `channel_comparison_feedback_shown` | 결과 화면의 로딩·카드·오류 중 첫 표시 | 공통 속성 | PostHog |
| `channel_comparison_rendered` | 선택한 3개 카드 표시 완료 | 공통 속성 | PostHog |
| `channel_comparison_failed` | 실패, 취소 또는 시간 초과 | 공통 속성, `failure_reason` | PostHog |
| `recommendation_result_saved` | 추천 결과 저장 API 성공 | `onboarding_migrated: boolean` | PostHog, GA4 |
| `simulation_result_saved` | 시뮬레이션 결과 저장 API 성공 | `channel_count: number` | PostHog, GA4 |
| `channel_comparison_result_saved` | 채널 비교 결과 저장 API 성공 | `channel_count: number`, `save_source: 'service_name' \| 'onboarding'` | PostHog, GA4 |

시작 이벤트는 입력 검증을 통과한 뒤 결과 화면으로 이동할 때 한 번 기록한다. 저장 이벤트는 API의 성공 콜백에서만 기록하므로 실패한 저장은 집계하지 않는다.


## 기반 계약과 후속 계측

event map에는 후속 계측용 PRD 이벤트도 정의되어 있다. 예를 들어 `tutorial_complete`는 계약이 준비된 상태다. `channel_detail_view`는 추천 결과의 상세 모달에 적용돼 있다. `channel_detail_view`의 GA4 alias는 `select_content`이고 `comparison_search` 같은 상세 행동은 PostHog에만 전송한다. 전체 destination은 registry를 기준으로 확인한다.

`channel_comparison_started`와 `channel_comparison_start`처럼 비슷한 이름은 자동 alias가 아니다. 기존 화면에서는 위 카탈로그의 이벤트를 계속 사용한다. 같은 행동에서 기존 이벤트와 PRD 이벤트를 동시에 호출하지 않는다. 이름·속성·destination 전환은 대시보드와 GA4 Key event 영향, 적용 시점을 검토한 후 별도로 진행한다.

## 호출 방법

### 성공·검증 완료 이벤트

```ts
trackClientEvent(ANALYTICS_EVENTS.simulationResultSaved, {
  channel_count: simulationResult.items.length,
});
```

event key가 속성 타입을 결정한다. 필수 속성 누락, 잘못된 enum, 미등록 key는 컴파일 단계에서 거부한다. 객체를 변수로 전달해도 미등록 key를 검사한다. 속성이 없는 이벤트에는 `{}`를 전달한다.

SDK 호출은 각각 `try/catch`로 격리한다. PostHog 실패가 GA4 전송을 막지 않고, 어느 SDK의 동기 예외도 저장 완료 처리나 화면 이동에 전파하지 않는다. 런타임 sanitizer나 key 검사, nullish 제거, 예산 변환은 수행하지 않는다. `any` 또는 타입 단언으로 호출부 검사를 우회하지 않는다.

### 화면·클릭·노출을 구분한다

`Analytics.Screen`은 하위 컴포넌트에 화면 맥락을 제공한다. 화면 진입만으로 제품 이벤트를 전송하지 않는다. 홈(`home`), 마이페이지 미리보기(`mypage`), 저장 목록(`saved_results`), 시뮬레이션 결과(`simulation_result`)에서 현재 화면과 확인된 로그인 상태를 전달한다. 세션 조회 중인 홈에서는 `is_logged_in`을 생략한다. 유입 경로를 확인할 수 없으면 `entry_point`도 생략한다. 이벤트 자체가 요구하는 필수 맥락이 빠지면 해당 이벤트를 전송하지 않는다. 같은 화면에서 하위 위치 구분이 필요한 경우에만 `Analytics.Scope`로 부모 맥락 중 필요한 값만 덮어쓴다.

마이페이지의 더보기는 현재 선택한 탭과 관계없이 추천 목록으로 이동한다. 시뮬레이션의 필터 열기는 사용자가 버튼을 누를 때만 기록한다.

```tsx
import { Analytics } from '@/shared/lib/analytics/analytics';

<Analytics.Screen name="mypage" isLoggedIn={isLoggedIn}>
  <Analytics.Link
    event="saved_result_list_expand"
    properties={{ result_type: 'recommendation' }}
    href="/mypage/saved-results"
  >
    더보기
  </Analytics.Link>
</Analytics.Screen>;

<Analytics.Screen name="simulation_result" isLoggedIn={isLogin}>
  <Analytics.Button
    event="simulation_filter_open"
    properties={{}}
    frame="button"
    type="button"
    onClick={() => setIsFilterOpen(true)}
  >
    필터 조정하기
  </Analytics.Button>
</Analytics.Screen>;
```

- 활성화 자체를 기록하는 버튼과 링크에는 선언형 API를 쓴다. 전환한 핸들러에서 같은 이벤트를 직접 전송하지 않는다.
- 즉시 저장은 활성 상태 확인 → `result_save_attempted` → `result_save_submitted` → 최종 결과 순서를 지키도록 핸들러에 둔다. 폼 제출, 탭·비교 선택 변경, 계산 요청, 로그인·저장 성공과 실패는 실제 결과를 아는 지점에서 명령형으로 기록한다.
- `Analytics.Button`과 `Analytics.Link`는 같은 Click 계약으로 공유 Button과 Next Link를 감싼다. 두 컴포넌트를 합성해 같은 이벤트를 기록할 때는 클릭당 한 번만 전송한다. 링크를 `Button`의 `render`로 사용할 때는 `nativeButton={false}`를 지정한다.
- Click은 이벤트 목록에 등록한 클릭만 받는다. 단일 자식의 기존 onClick이 끝난 후 같은 QueryClient의 수집기에 전달한다. 커스텀 컴포넌트는 onClick을 전달해야 한다. 조건부 실행이나 API 결과는 `const track = useAnalytics()`로 얻은 함수로 실제 완료한 곳에서 기록한다.
- View에는 로딩이 끝난 콘텐츠의 실제 DOM 요소를 연결한다. 화면에 50% 이상이 연속 500ms 보이면 한 번 전송한다. 비활성 탭에서 타이머를 중단하고 복귀하면 다시 측정한다. 재조회나 속성 변경만으로 반복 전송하지 않는다. 콘텐츠가 교체되면 viewKey를 바꾼다. 화면 재진입 시 다시 집계한다.
- 테스트에서는 `configureAnalyticsCapture(client, capture)`로 QueryClient에 수집기를 연결한다. 반환된 해제 함수를 호출하면 해당 수집기를 제거한다. 비교 시도 이벤트는 기존 도메인 수집기를 사용한다.

### 노출과 렌더 시점을 구분한다

일반 요소와 긴 콘텐츠는 활성 탭에서 기준 면적의 50% 이상이 연속 500ms 동안 화면과 교차해야 한다. 두 방식 모두 로딩이 끝난 콘텐츠의 실제 DOM에 ref를 연결한다.

| 기준 | 예시 |
| --- | --- |
| `Analytics.View`는 대상 전체 면적을 기준으로 한다. | 너비 800px, 높이 400px인 카드가 가로로 모두 보인다면 세로 200px부터 측정한다. |
| `useVisibleContent`는 각 축에서 대상과 뷰포트 중 작은 길이를 선택해 두 길이를 곱한다. | 높이 3,000px인 상세 패널을 높이 1,000px인 화면에서 가로로 모두 볼 수 있다면 세로 500px부터 측정한다. |
| 실제 렌더 시점을 기록하는 이벤트에는 면적이나 시간 조건을 적용하지 않는다. | `onboarding_step_view`는 질문이 활성화될 때, `saved_result_view`는 저장 상세가 정상 렌더링될 때 기록한다. |

아래는 `Analytics.Screen` 안에서 일반 요소를 관찰하는 예시다.

```tsx
<Analytics.View
  event="comparison_metric_view"
  properties={{ metric: 'impressions' }}
  viewKey={localRevision}
>
  {(ref) => <article ref={ref}>{content}</article>}
</Analytics.View>
```

면적이 기준 미만이 되거나 탭이 숨겨지거나 DOM 대상이 교체되면 진행 중인 측정을 취소한다. 다시 조건을 충족할 때부터 500ms를 잰다. `viewKey`와 `useVisibleContent`의 콘텐츠 키는 중복 방지에만 사용하고 이벤트에 포함하지 않는다.

면적 판정에는 `IntersectionObserver`가 알려 주는 교차 영역을 사용한다. 다른 요소에 가려졌는지, 투명한지는 확인하지 않는다. 관찰을 지원하지 않거나 면적이 0이면 노출 이벤트를 보내지 않는다.

## 헬스체크

공개 헬스체크는 외부 분석 호출 없이 200을 반환하고 내부 ECS 헬스체크는 204를 반환한다. 서버 SDK와 `health_check_requested` 전송을 제거했다. 브라우저는 기존 `/ingest` 프록시를 사용한다.

## 채널 비교 전환

[CHA-196](https://linear.app/chaesozip/issue/CHA-196)의 [채널 비교 전환 성능 대시보드](https://us.posthog.com/project/497395/dashboard/2513598)에 전환 이벤트를 기록한다. `repeated_click` 속성을 제거했으므로 이에 의존하는 기존 차트는 현재 단계에서 사용할 수 없다. 비교 결과 저장은 별도 이벤트다.

| PostHog 공통 속성 | 의미 |
| --- | --- |
| `attempt_id` | 유효한 클릭마다 시작한 시도를 식별하는 무작위 UUID. 같은 전환의 모든 이벤트에서 공유한다. |
| `entry_point` | 전체 비교는 `compare`, 추천 결과는 `recommend` |
| `variant` | 기준값은 `before`, 비교 링크 대기 표시는 `feedback`이다. 이후 단계는 `skeleton`, `route_prefetch`, `after`로 구분한다. |
| `duration_ms` | 첫 유효한 이동 핸들러 진입 시점부터 `performance.now()`로 계산한 누적 밀리초. 숫자로 반올림하며 시작 값은 0이다. |

### 측정 시점과 종료

- 기존 `before` 구현은 반복 클릭 여부를 종료 이벤트의 `repeated_click`으로 기록했다. 현재 구현에서는 해당 속성을 전송하지 않는다.
- `feedback`에서는 채널 3개를 선택하면 비교 링크를 표시하고, 같은 탭에서 `onNavigate`가 호출될 때 시도를 시작한다. 새 탭 열기는 제외한다. 이동 중 재입력은 차단하거나 별도로 계측하지 않으며, 새 이동이 시작되면 기존 시도를 취소하고 새 시도를 기록한다. 이 단계에서는 자동 prefetch를 끈다.
- 첫 피드백 이벤트는 결과 화면의 로딩·카드·오류가 처음 표시될 때 기록한다. 링크 대기 문구의 표시 시간은 Lab과 Production 측정기가 별도로 관찰하며 PostHog 이벤트로 보내지 않는다.
- 유효한 결과 화면의 커밋에서 라우트 진입을 기록한다. 첫 피드백과 완료는 커밋 이후 첫 `requestAnimationFrame` 시각으로 근사한다. 실제 픽셀 표시 시각과 차이가 날 수 있다. 빈 fallback과 채널 변경 중 이전 데이터는 완료로 세지 않는다.
- 로딩 없이 카드가 바로 표시되면 첫 피드백과 완료를 같은 시각에 기록한다.
- 각 시도는 `rendered` 또는 `failed`로 한 번만 종료한다. 다음 비교 클릭에는 새 UUID를 부여한다. 직접 진입, 새로고침 후 복원, 저장된 비교 상세, 결과 내부 채널 교체와 단순 API 재조회는 새 시도를 만들지 않는다.
- 계측에는 시간 제한을 두지 않는다. 30초를 넘긴 성공도 실제 표시 시간으로 집계하며, 지연 기준은 PostHog에서 duration_ms로 분석한다. 완료·실패·이탈 신호가 없는 시도는 미완료로 남는다.

| `failure_reason` | 판정 |
| --- | --- |
| `cancelled` | 뒤로 가기, 다른 화면 이동, 진행 중 대상 교체 또는 `pagehide`. 단순 탭 전환은 제외한다. |
| `api_error` | 타임아웃을 제외한 기존 쿼리 재시도 종료 후 최종 오류 또는 요청한 세 카드를 구성할 수 없는 결과 |
| `navigation_error` | 비교 결과 라우트 오류 경계 진입 |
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
| `NEXT_PUBLIC_ANALYTICS_ENVIRONMENT` | `production` / `staging` / `development`. 미설정·잘못된 값은 비활성 처리 |
| `NEXT_PUBLIC_ANALYTICS_DEBUG` | `true`일 때 활성 환경에서 PostHog debug와 GA4 DebugView 활성화 |

`NODE_ENV === 'production'`이면서 analytics environment가 `production` 또는 `staging`일 때만 초기화·전송한다. 별도 `NEXT_PUBLIC_ANALYTICS_ENABLED` flag는 사용하지 않는다. 개발 서버와 테스트에서는 운영 키가 있어도 초기화하지 않는다. PostHog token 또는 GA measurement ID가 없는 도구는 초기화하지 않는다.

헬스체크가 유일한 사용처였던 서버 PostHog client와 `posthog-node` 의존성도 제거했다. `NEXT_PUBLIC_POSTHOG_HOST`는 현재 코드에서 사용하지 않으며, 브라우저는 기존 `/ingest` 프록시로 전송한다. Doppler의 기존 값은 이 작업에서 삭제하지 않는다.

PostHog는 `instrumentation-client.ts`에서 초기화하고 `loaded` 콜백으로 첫 자동 pageview 전에 `environment`를 공통 속성으로 등록한다. PostHog 초기화 예외는 Sentry와 API 오류 interceptor의 초기화를 막지 않는다. loaded 완료 전에는 명시적 이벤트를 전송하지 않는다. GA4는 측정 ID와 dataLayer가 모두 준비되었을 때만 호출한다.

### 자동 수집과 녹화 검증

- PostHog before_send에서 현재·최초 URL과 referrer를 정리한다. 쿼리와 해시를 버리고 동적 경로는 템플릿으로 바꾼다. 외부 유입은 origin만 남긴다. 새 정적 화면은 privacy.ts에 추가한다. 서비스명과 사용자 값은 UTM에 넣지 않는다.
- 본문과 입력은 녹화 전에 마스킹하고 폼, 업로드, 링크와 미디어를 차단한다. 요청과 응답, 헤더, 콘솔은 기록하지 않는다. PostHog 자동 예외 수집은 끄고 Sentry의 기존 오류 추적을 사용한다. 설정 변경은 기존 수집 데이터에 소급되지 않는다.
- GA4는 next/script로 태그를 로드한다. 자동 페이지뷰를 끄고 페이지 위치, 제목, 이전 경로를 정제한 뒤 pathname이 바뀔 때 한 번 전송한다. 쿼리만 바뀌면 기록하지 않는다.
- 배포 전 GA4 웹 스트림의 [향상된 측정](https://developers.google.com/analytics/devguides/collection/ga4/views)에서 브라우저 기록 변경에 따른 페이지뷰 및 원문 URL을 포함하는 자동 상호작용 수집을 끈다. DebugView와 PostHog Live events에서 가상 서비스명, 파일명, 결과 ID를 넣어 첫 진입과 SPA 이동의 중복·원문 노출을 확인한다. [리플레이](https://posthog.com/docs/session-replay/privacy)에서 입력과 업로드, URL, 콘솔 및 네트워크도 대조한다.

### 배포와 복구

- 배포 **빌드 전에** Doppler에서 `NEXT_PUBLIC_ANALYTICS_ENVIRONMENT`를 명시한다. 기존 배포에는 없던 값이므로, 누락한 채 배포하면 운영 수집이 중단된다. cd-seoul은 production 값과 두 도구의 키가 있는지 확인한 뒤 빌드한다. 설정값은 출력하지 않는다.
- `NEXT_PUBLIC_*`는 빌드에 고정된다. 환경을 바꾸려면 해당 환경값으로 다시 빌드·배포한다. staging은 별도 PostHog 프로젝트와 GA4 stream/property를 사용하는 것을 권장하며, 실제 분리 여부는 배포 담당자가 확인한다.
- 적용 후 기존 6개 이벤트를 각각 한 번 발생시켜 이름·필수 속성·발생 횟수·metadata와 양쪽 수신을 확인한다. SDK mock 테스트는 실제 수집 성공을 보장하지 않는다.
- 문제가 있으면 기존 배포 artifact로 되돌릴 수 있다. 기존 이벤트 이름은 유지하지만 `repeated_click`에 의존하는 차트는 현재 단계에서 사용할 수 없다. 헬스체크 분리 이후 빌드한 artifact로 복구하면 서버 분석 없이 이전 브라우저 환경 정책을 적용할 수 있다.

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

- 신규 이벤트는 `AnalyticsEventMap`과 `ANALYTICS_EVENT_REGISTRY`에 함께 등록한다. typed event key 문자열로 호출할 수 있다. `ANALYTICS_EVENTS`는 기존 화면 호출부를 유지하기 위한 상수이며 값은 event map의 key로 검증한다.
- 이벤트를 추가하거나 속성을 바꾸면 이 문서의 카탈로그와 콘솔 설정을 함께 갱신한다.
- 저장 이벤트는 성공 콜백에서만 호출한다.
- 이메일, 서비스명, 원문 검색어, 오류 메시지, 온보딩/저장 결과 ID 등 사용자 식별값과 자유 형식 입력값을 속성에 포함하지 않는다. 비교 시도별 무작위 UUID와 계약에서 명시한 카탈로그 `channel_id`만 허용한다.

### 홈과 추천 온보딩

`home_feature_selected`는 홈의 추천·비교·시뮬레이션 진입 클릭을 기록한다. 고유 속성은 `feature`, `placement`, `service_name_prefilled`다. `hero`, `folder`, `final_cta`는 `Analytics.Link`를 사용하고 추천 링크만 `markRecommendEntry()`를 호출한다. `finder`는 Enter와 버튼 제출을 모두 처리하는 폼에서 공백을 제외한 유효한 입력을 확인한 뒤 한 번 기록한다. 추천을 선택한 같은 탭에서는 30초 이내 첫 온보딩 진입에 `entry_point=home`을 붙인다. 저장소를 사용할 수 없거나 다른 경로로 진입하면 `direct`로 기록한다.

`tutorial_begin`은 온보딩을 처음 표시할 때 기록한다. `onboarding_step_view`는 질문이 활성화된 시점이고, 스크롤에 따른 실제 픽셀 노출 여부를 뜻하지 않는다. 완료는 유효한 다음 동작에만 기록하며 수정 완료 시 값이 바뀐 경우 `onboarding_answer_update`를 추가한다. 사전 입력으로 건너뛴 서비스명 단계는 완료로 기록하지 않는다. 서비스 형태 변경에 따른 광고 목표 재선택도 수정으로 구분한다. 입력 원문과 파일명은 이벤트에 넣지 않는다.

`onboarding_submit_fail`은 파일 읽기·업로드 URL 발급·파일 업로드·제출 중 실패한 구간과 오류 범주만 기록한다. 제출 성공은 기존 `recommend_onboarding_completed`를 사용한다. 파일 오류 메시지는 UI에서 계속 표시하고 이벤트에는 전송하지 않는다.


### 추천 결과와 채널 상세

- `recommendation_view`는 신규 추천 결과의 헤더가 500ms 이상 보였을 때 한 번 기록한다. 저장 추천 상세는 포함하지 않는다. 결과 목록 재조회로 중복 기록하지 않는다.
- 비교 선택은 `recommendation_compare_add`, `recommendation_compare_remove`, `recommendation_compare_limit_reach`로 구분한다. `channel_id`는 API 채널 카탈로그 ID, `rank`는 목록의 1부터 시작하는 위치, `selected_count`는 동작 후 선택 수다. 저장 추천 상세는 읽기 전용이라 이 이벤트를 보내지 않는다. 선택만으로 기존 `channel_comparison_started`는 보내지 않는다.
- `channel_detail_view`와 `channel_detail_tab_view`는 상세 조회가 성공한 뒤 현재 탭 내용의 노출을 확인한다. 로딩·오류 상태와 잠금 카드는 제외한다. 채널 상세는 모달을 열 때 한 번, 탭은 선택해 노출될 때마다 기록한다. 저장 추천에서 열었으면 `entry_point=saved_result`다.
- 추천 헤더와 상세 패널은 `useVisibleContent`로 화면에 표시 가능한 면적을 기준으로 측정한다. 모달에서 첫 노출이 확인되면 상세 이벤트를 탭 이벤트보다 먼저 기록한다. 탭을 바꾸면 이전 패널의 퇴장 애니메이션 중에는 측정하지 않는다.

### 저장 결과 재열람 계측

- `saved_results_tab_view`: 저장 결과 탭을 실제 전환할 때 전환된 `result_type`을 기록한다. 첫 탭의 자동 선택은 제외한다.
- `saved_result_open`: 저장 결과 상세 링크를 활성화할 때 `result_type`을 기록한다. 링크의 prefetch는 기록하지 않는다.
- `saved_result_list_expand`: 마이페이지의 더보기 링크를 활성화할 때 기록한다. 현재 링크는 추천 목록을 열므로 `result_type`은 `recommendation`이다.
- `saved_result_view`: 저장된 추천·비교·시뮬레이션 상세의 데이터가 정상 렌더링된 뒤 한 번 기록한다. 같은 화면에서 재조회하거나 오류에서 복구해도 중복 기록하지 않는다. 사용자나 결과 ID, 제목, 서비스명은 분석 속성에 포함하지 않는다. 채널 개수는 `channel_count`만 기록한다. 정상 렌더링 기준이므로 화면 가시 영역이나 가림 여부를 판정하지 않는다.

### 예산 시뮬레이션 계측 (CHA-207)

직접 채널 선택과 추천 결과 가져오기는 선택 완료 시 `simulator_run_started`를 전송하며 추천 가져오기에만 `simulation_recommendation_import`를 추가한다. 기존 시뮬레이션에서 채널을 추가할 때는 새 시작으로 세지 않는다.

필터 열기와 기간 선택은 사용자의 명시적인 동작에서 기록한다. 예산은 슬라이더 조작 완료 시에만 구간으로 변환해 전송한다. 계산 요청 직전에 `budget_simulation_start`, 최종 성공 또는 실패에 각각 `budget_simulation_complete` 또는 `budget_simulation_fail`을 기록한다. 원 단위 금액과 오류 메시지는 전송하지 않는다. 구간은 0, 50만 원 미만, 50만 원 이상 200만 원 미만, 200만 원 이상 500만 원 미만, 500만 원 이상 1000만 원 이하, 1000만 원 초과다.

## 결과 저장 전환

- `result_save_attempted`는 활성 저장 버튼을 누를 때 기록한다. 비교 비회원도 클릭은 기록하지만 저장 요청은 하지 않는다.
- `result_save_login_prompt_viewed`는 비교 비회원 안내가 화면에 50% 이상 500ms 노출될 때 기록한다.
- `result_save_submitted`는 실제 저장 요청을 시작할 때 한 번 기록한다. 추천의 ONB-007 복구 후 재시도는 같은 제출로 취급한다. 입력 모달을 닫으면 제출이나 실패를 기록하지 않는다.
- `recommendation_save_fail`, `channel_comparison_save_fail`, `budget_simulation_save_fail`은 최종 실패만 기록한다. 오류 메시지, 서비스명, 이메일은 보내지 않는다.
- `login`은 직접 이메일·Google 로그인과 Google 계정 연결을 통한 로그인 성공에만 기록한다. 세션 복원과 회원가입 시작은 제외한다.
- 위 저장 시도·안내·제출 이벤트는 PostHog 전용이다. 기존 저장 성공 이벤트와 로그인 이벤트는 기존 설정대로 PostHog와 GA4에 전송한다.
