# Pioneer Next Improvement Instruction

## 2026-09-17 Core Identity Correction

- Define Pioneer as a game about **predicting changing commodity prices from imperfect information and reinvesting the profit to grow a fleet**.
- Make the primary loop `gather information → compare reliability and expiry → predict port/item movement → buy and assign cargo → sail and sell → review forecast accuracy → expand fleet and information network`.
- Give every rumor a source, confidence, affected port/item, expected direction/range, and expiry. Conflicting reports are intentional decision material, not errors.
- Fleet growth must increase the number, distance, and diversity of market predictions the player can act on simultaneously; it must not be a detached collection layer.
- Release validation must confirm that a new player makes at least one information-led trade and understands why the prediction succeeded or failed before route optimization dominates play.

## Scope
- Project: `C:\Development\2_Pioneer`
- Task class: follow-up improvement planning
- Build: do not build until the next implementation batch is complete.

## Next Tasks

### 1. Route Risk / Profit Summary
- Add a compact route summary before departure that compares expected profit, travel time, risk level, and likely threat sources for the selected trade route.
- Surface the same summary near any route confirmation CTA so the player can decide without jumping between map, cargo, and market panels.
- Validation: create or update at least 3 logic tests covering profitable low-risk, profitable high-risk, and unprofitable/blocked routes.

### 2. Fleet / Trade Screen Flow
- Review the fleet management and trade screens as one continuous flow: select fleet, inspect cargo capacity, choose market goods, confirm route, then depart.
- Reduce duplicated decision points and make back/confirm states explicit so players do not lose the selected fleet, cargo, or route when moving between screens.
- Validation: manually verify loading, empty fleet/cargo, error/retry, 100+ goods or routes, and long Korean item names without layout breakage.

### 3. Release Artifact Consistency
- Audit root, `release/`, `dist/`, and any configured Drive copy path for duplicate or stale Pioneer portable executables.
- Keep exactly one current portable executable name in the expected format and document any intentionally retained helper/runtime files.
- Validation: report artifact path, version, timestamp, size, stale-file cleanup result, and Drive copy status after the next release build.

## Completed 2026-06-29 v1.5.0

- Completed Route Risk / Profit Summary.
- Added route summary near the route confirmation CTA.
- Added three route-summary logic tests.
- Verified with npm test and npm run build.

## Remaining Follow-up

- Completed Fleet / Trade Screen Flow in v1.6.0.
- Release Artifact Consistency remains for the next release build batch.


## Completed 2026-06-29 v1.6.0

- Completed Fleet / Trade Screen Flow.
- Added selected-ship flow strip and three fleetTradeFlow tests.
- Verified npm test and npm run build.
- Release artifact audit completed; portable packaging blocker resolved by recreating C:/temp/pioneer-electron HTTP-server Electron wrapper.
## Completed 2026-06-30 v1.6.0 Release Artifact Consistency

- Recreated the missing `C:/temp/pioneer-electron` Electron wrapper with an internal `127.0.0.1` static server for the Vite build.
- Built `release/Pioneer_v1.6.0_portable.exe` and copied it to the project root.
- Removed stale local `Pioneer_v1.4.1_portable.exe` artifacts and release helper output.
- Synced the latest executable and planning documents to Google Drive.
## Completed 2026-07-03 Metadata And Persona Recheck

- Rewrote persona feedback into readable UTF-8 text.
- Cleaned `package.json` description so project metadata no longer exposes mojibake.
- Confirmed the route-summary and fleet-trade-flow improvements are already implemented; remaining risk is visual density QA with long Korean labels.

## Completed 2026-07-03 Portable Refresh

- Rebuilt the Electron portable after syncing the latest Vite `dist/` into `C:/temp/pioneer-electron`.
- Verification: `npm test` 25/25, `npm run build`, wrapper `npm run dist` with local HTTP server check.
- Copied `Pioneer_v1.6.0_portable.exe` to project root, `release/`, and Google Drive.


## 2026-09-18 전체 프로젝트 공통 완료 조건

1. **첫 5분 핵심 루프**: 시작 10초 안에 목표가 읽히고, 5분 안에 첫 판단→실행→결과→보상/손실→다음 목표가 한 번 완결되어야 한다.
2. **판단 전후 피드백**: 선택 전 예상 이득·위험·비용, 실행 직후 성공·실패·상태 변화, 결과 화면의 원인·변화·다음 점검 행동을 같은 흐름으로 제공한다. 정답을 자동 추천하지 않는다.
3. **출시 증거 패키지**: 테스트·빌드·첫 5분 수동 확인·대표 실행 화면·로딩/빈 상태/오류/저장 복귀·버전과 검증 날짜를 기록한다. 수행하지 않은 항목은 미검증으로 표시한다.

공통 기준 원문: `C:\Development\_workspace_docs\전체_프로젝트_공통_개선기준_2026-09-18.md`

## 2026-09-18 프로젝트별 고유 개선 3개
> 아래 세 항목은 이 프로젝트의 고유 우선순위다. 구현 후에만 완료로 표시한다.

1. [완료·자동 검증] 정보 출처·신뢰도·유효 기간·대상 시장을 한 카드에 표시하고 동일 시장·품목의 반대 예측을 `상충 정보`로 우선 표시
2. 거래 전에 플레이어가 예상 방향과 투자 이유를 기록
3. 적중 수익으로 정보망·동시 운용 선단이 확장되는 성장 연결

### 2026-09-21 완료 근거

- 예시 화면: `docs/design-references/2026-09-21-prediction-conflict-comparison.png`
- 구현: `src/predictionSignals.js`, `src/App.jsx` 보유 예측 카드
- 자동 검증: `src/predictionSignals.test.js`에서 상충 판정·제외 조건·결정 우선 정렬 검증
- 미검증: 실제 플레이에서의 상충 발생 빈도, 데스크톱·좁은 폭 카드 밀도
- 다음 개선 후보: 투자 이유 기록과 예측 결과를 연결하는 사후 검토 화면


## 2026-12-05 v1.10.2 유료 예측 관측과 거래 판단 일지

현재 거래 판단 일지에는 실제 유료 예측 적용과 대응 매도 근거가 있습니다. 격리 데스크톱에서 검증 대기, 적용 전 매도, 저장 복귀를 확인했습니다.

내장 렌더러의 별도 격리 브라우저에서 시장 2턴이 자연 경과한 뒤 적용 관측과 일치 매도의 실수령 149금을 확인했습니다.

선택형 항해사 알림은 별도 개선 후보입니다. 기존 화면 05에서 구입 비용과 적용 근거를 확인할 수 있습니다.


## 2026-12-05 v1.10.3 실제 출항·입항 효과음 연결

- 기존 그려진 선박·돛 프레임, 다층 물결·항적·입항3레이어, 실제 화물과 시세 관측/승인 매도 구분을 유지했다. 실제 선박이 출항 상태로 바뀔 때 기존0.38초 출항음을, 의도한 목적 항구에 실제로 정박할 때 기존0.12초 짧은 항구음을 한 번 연결한다. 배 선택·저장 복원·정지 프레임·미관측 신규 선박·항구 근처 취소·해상 정지는 입항 성공으로 알리지 않는다. 신규 음원·타이머·의존성 없이 기존 매매음과 오보에/아코디언 뱃노래 BGM,3음성/160ms중복제한·초점/숨김/무음 정리를 재사용했다.
- 기존105+신규6=111 Node 검사를 통과했다. 주저자 Claude Sonnet5.5의4개 좁은 편집을 역으로 제거하면 소유3파일의 원래 전체 텍스트가 복원되어 항해·시장·화물·금·세금·예측·저장·난수 코드를 그대로 보존함을 확인했다.198빌드입력·105ASAR·27renderer·동일76의존성·기존22미디어와CSS, 공식Electron33.4.11 전체실행구성을 대조했다. 출항/입항음 각각1회 및 매매2회를 후보와 표준에서 실제 재생 시작과 준비 상태로 관측했다. 실제 항해는 후보 316.7초, 표준 286.8초였으며 시계를 가속하지 않았다. 입항 화물, 첫 판매/입항후판매의 표시 순수령금과 실제 잔고/누적수령 증가,3해상도 제어기 배치, 같은 저장 콜드 복귀시 소리 재생0을 확인했다.
- 표준 실행본 D:\CodexOutputs\Pioneer\Pioneer.exe; EXE SHA256 c138cd2f2352ff0afa1b7a71191c3e52862e09042534b96ace2d7102e410f600; ASAR SHA256 ea615eae9df10323dc8ad906a16c02381fd78e50a090ca20e63fb517cbce5237. 근거 D:/CodexBuilds/tasks/presentation-implementation-20261205/02.
- 사람 청감·미적 선호·학습/재미·장기 대규모 선단은 별도다. 기존 지도 확대 원화 흐림 미해결은 유지하며, 물리 PC 입력·전경창·들리는 소리·스크린샷 파일·외부 게시/푸시/설치를 수행하지 않았다.
