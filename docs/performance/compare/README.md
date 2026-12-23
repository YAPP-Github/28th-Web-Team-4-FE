# 비교 결과 전환 성능 측정 (CHA-192)

Lab은 고정 지연에서 UI와 요청 흐름을 비교한다. Production은 배포된 사이트에서 실제 API를 포함한 체감 시간을 확인한다. 두 환경의 표본은 따로 집계한다. 운영 측정도 게스트 Chromium의 합성 테스트이므로 실제 이용자 전체의 PostHog 분포와는 차이가 있다.

| 환경 | 진입점 | 네트워크 / CPU | 비교 API 지연 | 조건당 최초 + 재방문 | 합계 |
|---|---|---|---|---|---|
| Lab | 전체 비교, 추천 결과 | 일반 | 100ms | 30 + 30 | 120 |
| Lab | 전체 비교, 추천 결과 | Slow 4G / 4배 감속 | 500ms | 30 + 30 | 120 |
| Lab | 전체 비교, 추천 결과 | Slow 4G / 4배 감속 | 2,000ms | 30 + 30 | 120 |
| Production | 전체 비교 | 일반 | 실제 응답 | 60 + 60 | 120 |

## 수동 실행

[Compare navigation performance](../../../.github/workflows/compare-performance.yml)가 기본 브랜치에 반영되고 해당 버전이 배포된 후 GitHub Actions의 **Run workflow**에서 실행한다. 한 번에 한 환경을 선택한다. 같은 워크플로 실행은 직렬화되므로 앞 실행이 끝난 뒤 다음 실행을 요청한다.

1. 개선 전 커밋에서 `target=lab`, `mode=smoke`로 12건을 확인한다. `target=production`, `mode=smoke`는 실제 운영에서 2건을 실행한다. 배포를 확인하려면 `before_sha`에 배포한 커밋의 전체 SHA를 넣는다.
2. 각 환경에서 `mode=before`로 실행한다. Lab 360건과 Production 120건을 검증한 후 아래 절차로 저장한다.
3. 개선 후에는 앱의 `comparison-attempt.ts`에서 `VARIANT`가 실제 개선 단계와 일치해야 한다. `stage`는 `feedback`, `skeleton`, `route_prefetch`, `after` 중 선택한다. `after` 및 `before-after` 모드에서 기본값 `before`를 두면 `after`로 해석한다.
4. Lab 전후 비교는 `mode=before-after`에 `before_sha`와 `after_sha`를 지정한다. 각 앱의 코드를 별도 worktree에 꺼내 **동일 Job, 동일 측정기**로 차례로 빌드하고 360건씩 실행한다. SHA를 생략하면 해당 워크플로 커밋을 사용한다. 이 모드의 `before_sha`는 필수다.
5. Production은 개선 버전 배포 후 `mode=after`로 실행한다. `after_sha`로 배포본을 확인할 수 있다. 저장소의 Production Before와 비교한다. 배포 시점, 러너와 실제 백엔드 부하가 다를 수 있다.

요약과 P90 단축률은 Job Summary에서 확인한다. `pr_number`를 지정하면 성공한 실행에서만 해당 번호의 봇 댓글을 환경별로 갱신한다. 측정 Job은 읽기 권한만 사용한다. 빌드와 전후 비교를 포함한 제한 시간은 180분이다.

## 기준값 저장과 재검증

실행별 Artifact 보존 기간은 14일이다. 정식 Before 실행의 **manifest.json, raw.json, summary.json**만 아래 경로에 저장하고 함께 커밋한다. 중간 기록, Trace, 스크린샷, Smoke 결과는 커밋하지 않는다.

```text
docs/performance/compare/
  lab/before/
  production/before/
```

아래 명령은 `LAB_RUN_ID`와 `PRODUCTION_RUN_ID`에 성공한 두 실행의 ID를 지정한 뒤 사용한다. 기준값 폴더가 이미 있으면 덮어쓰지 않고 중단한다.

```bash
set -e
for target in lab production; do
  run_id="$LAB_RUN_ID"
  if [ "$target" = production ]; then run_id="$PRODUCTION_RUN_ID"; fi
  attempt="$(gh api "repos/{owner}/{repo}/actions/runs/$run_id" --jq .run_attempt)"
  tmp=".context/tmp/compare-$run_id-$attempt"
  gh run download "$run_id" -n "compare-$target-$run_id-$attempt" -D "$tmp"
  node --run perf:compare:validate -- --save-before "$tmp/before"
done
node --run perf:compare:validate
```

검증기는 조건·회차별 누락과 중복, 성공 시 필수 시간과 API 대상, 집계 불일치를 검사한다. 두 결과를 비교할 때 측정기 해시, 브라우저와 환경 설정이 달라지면 비교를 거부한다. Lab은 동일 실행 ID·시도·CPU·OS도 요구한다. 측정기가 바뀌면 같은 측정기로 다시 수집한다.

## 로컬 재현

Node 24, pnpm 11.4와 Chromium이 필요하다. Lab은 로컬 모의 API와 Next standalone 빌드를 사용한다. 실행 시 `.next`를 다시 빌드하므로 이 결과물을 배포하지 않는다.

```bash
mise install
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
node --run perf:compare:before -- --smoke
node --run perf:compare:validate -- comparison-results/<실행-폴더>
node --run perf:compare:before
node --run perf:compare:after -- --stage feedback
node --run perf:compare:after -- --stage skeleton --smoke
node --run perf:compare:after -- --stage route_prefetch --smoke
node --run perf:compare:after -- --stage after --smoke
node --run perf:compare:after
```

각 실행은 해당 단계의 체크아웃을 사용한다. `feedback` 단계는 `Link`의 자동 prefetch를 끄고 대기 표시를 측정한다. `skeleton` 단계는 같은 링크 설정에서 라우트와 최초 조회에 동일한 스켈레톤을 표시한다. `feedbackMs`는 링크 대기 표시를 포함한 첫 반응이므로, 스켈레톤 노출과 채널 변경 중 기존 결과 유지는 `node --run test:e2e:comparison-analytics`로 확인한다. 버튼과 링크를 모두 지원하는 동일한 측정기로 기준값을 다시 수집한다. 별도 앱 경로는 `--app`, 새 출력 경로는 `--out`으로 지정한다. `node --run perf:compare:production:before`와 `node --run perf:compare:production:after`는 실제 **https://chaeso-zip.com/compare**에 접속한다. 정식 운영 실행은 Actions에서 한 번만 수행한다.

`route_prefetch` 단계는 세 번째 채널을 선택하면 활성화되는 `Link`의 자동 prefetch를 사용한다. `after` 단계는 같은 링크의 `onNavigate`에서 비교 조회도 시작한다. 각 단계의 체크아웃에서 측정한 뒤 결과 폴더별로 검증한다. `raw.json`에서 최초 방문의 RSC·JS 요청 시점과 `apiStartMs`, `routeEnteredMs`를 비교한다. 정상 최초 방문은 비교 API 1회, 같은 세션의 60초 이내 재방문은 0회가 기대값이다.

## 측정 규칙과 해석

- 단일 Chromium, 1440×960, 재시도 0회. 각 쌍은 빈 브라우저 컨텍스트에서 시작한다. 최초 결과 표시 후 뒤로 가서 같은 세 채널로 60초 안에 다시 진입한다. 최초 방문이 실패하면 재방문도 실패로 남긴다.
- Lab은 `/compare`에서 네이버·카카오·메타, `/recommend/comparison-guest`에서 잠기지 않은 메타·유튜브·구글을 선택한다. 모의 서버에 등록된 게스트 온보딩 ID를 사용한다. 첫 채널 선택 직전에 감속을 적용하고 캐시는 유지한다. Slow 4G는 지연 562.5ms, 다운로드 180,000B/s, 업로드 84,375B/s다.
- Production은 계정과 온보딩을 생성하지 않는다. 최초 실행 시 공개 목록 첫 페이지의 세 채널 ID를 고정한다. 이후에는 저장한 ID를 같은 순서로 선택한다. 채널 누락, HTTP 429, 배포 자산 버전 변경, 단계 불일치 시 중단한다. 브라우저의 PostHog·GA·Sentry 전송을 CDP로 차단한다. 운영 서버 접근 로그와 API 부하는 발생한다.
- `clickEpoch`는 활성화된 비교 버튼 또는 링크의 클릭 시각이다. 나머지는 클릭 기준 ms다. `feedbackMs`는 버튼·링크 대기 상태, 로딩, 오류 또는 카드가 처음 보이는 프레임이다. `routeEnteredMs`는 결과 화면이 앱의 라우트 진입을 기록한 시각이다. `renderedMs`는 세 채널 제목이 뷰포트에 모두 보이고 결과 로딩이 끝난 프레임이다. 프레임 검사는 DOM과 requestAnimationFrame을 사용하므로 실제 디스플레이 출력 시각과 차이가 있다.
- `requests`는 CDP에서 관측한 비교 API, RSC, JS별 시작·헤더 수신·종료 시간과 캐시 및 prefetch 신호를 담는다. 클릭 전 요청은 음수다. 첫 비교 요청의 시작과 본문 수신 완료를 `apiStartMs`와 `apiEndMs`에 기록한다. 조회가 없는 재방문은 두 필드 모두 null이며 API 통계에서 제외한다. 응답이 끝나지 않은 요청은 종료 시각이 null이다.
- `summary.json`은 성공한 표본에서 조건별 nearest-rank P50·P90·P95·최댓값을 구한다. 실패와 시간 초과는 전체 건수에 포함하며 실행은 실패로 표시한다. 강제 중단 시 `samples.jsonl`로 완료된 시도를 확인한다.
- 조건별 결과 시간이 가장 긴 3건, 첫 반응이 가장 느린 1건과 실패를 진단 대상으로 남긴다. Lab은 Trace와 스크린샷을 보관하고 업로드 전에 Trace의 쿠키와 인증 헤더를 제거한다. `pnpm exec playwright show-trace <파일.zip>`으로 확인한다. 운영은 Trace를 만들지 않고 게스트임을 확인한 성공 화면의 카드 영역만 캡처한다.
