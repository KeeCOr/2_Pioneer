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


## Latest canonical terrain blend delivery1.10.4 / 2026-12-06

Pioneer 1.10.4는 이미 3e13cbdb에 커밋된 현재 정본 terrainDetailGeometry.js를 그대로 패키징한 빌드입니다. 직전 최종본 1.10.3과 이번 빌드 전 정본 dist는 불투명도 식으로 Math.max(0,(zoom-2.2)/1.8)을 쓰지만, 현재 소스는 Math.max(0,(zoom-1.6)/2.4)를 쓰고 zoom>=4에서는 여전히 1입니다. 따라서 추적 줌 2.2에서 불투명도는 기존 0, 현재 0.25이며, 추적 카메라가 붙기 전부터 이미 있던 마스크 처리된 지형 디테일 블렌딩이 시작됩니다. 소스의 주석과 식은 이미 존재했고 이번에는 재빌드를 위해 패키지 버전만 바꿨습니다. 새 아트, 기능 통합, 지형 탐색, 전투, 경제, RNG, 저장, 오디오 변경은 없고, 기존 해양 교역·함대 관리 핵심 루프도 유지됩니다. PNG 해상도 개선이나 사람이 느끼는 시각 품질 향상은 주장하지 않습니다. 현재 무시 대상인 정본 dist는 해시 검증된 새 Vite 27개 파일로 갱신했고, 기존 dist 전체와 기존 표준 1.10.3 전체는 보존했습니다.

Node 테스트 111개가 통과했고 프로덕션 의존성 취약점은 0건입니다. 기존 추적 불투명도 회귀 테스트는 이전 코드에서 RED, 현재 코드에서 GREEN이며 경계값은 1.6=0, 4=1, 24=1입니다. 현재 정본 입력 198개를 고정해 비공개로 스테이징했고, 기존 vendor 파일 9410개는 고정 복사하여 install이나 캐시 변경이 없었습니다. 새 Vite 5.4.21이 만든 현재 렌더러 27개와 Electron 진입점·버전 메타데이터·의존성을 ASAR 105개 및 무결성 블록 전체와 대조했습니다. 의존성 76개는 이전 실행본과 바이트 단위로 같습니다. 포터블 외부 73개는 실제 EXE로 직접 스트리밍했고 ASAR 외 엔진 파일 72개는 기존 Electron 33.4.11과 정확히 일치하며 미디어/에셋은 변경이 없습니다. 컴파일된 JS는 불투명도 식을 교체하면 기존 번들과 바이트 단위로 같고, 달라진 것은 번들 해시 파일명, index 참조, 패키지 버전뿐입니다. 별도 브랜치나 cherry-pick은 쓰지 않았습니다. 후보와 실제 표준 최종본 모두 숨김·음소거 상태의 엄격한 kernel job이 네이티브 PASS였습니다. 실제 새 게임에서 양털 1개를 실제로 판매한 결과은 화물 8→7이고 표시 순수령금이 실제 totalEarned 증가분과 일치했습니다. 실제 UI에서 줌 리셋 1.35 후 신뢰된 1.5배 줌 버튼 2회는 줌 3.0375, 지형 캔버스 불투명도 0.598958이었고 4회는 불투명도 1, 리셋 시 0이었습니다. 800x650, 1080x800, 1440x1000 세 크기에서 캔버스는 양의 경계와 픽셀을 가졌고 컨트롤은 뷰포트 안에 있었으며 문서 가로 오버플로는 0이었습니다. 실제 UI로 Marseille 경로 미리보기와 확정을 하면 이동 상태가 되고 좌표가 실제로 바뀌었습니다. 실제 선박 추적 줌 2.2에서 지형 캔버스 불투명도는 약 0.25였고 표시된 지형 스프라이트는 수백 개였습니다. 애플리케이션 상태, RNG, 시계, 지형 주입은 없었습니다. 패키지된 렌더러 URL 27개는 모두 응답이 0 또는 200이었고 file 프로토콜, 바이트, SHA가 일치했습니다. 엄격 종료 후 소유 PID, 리스너, job, 보이는 창, 포그라운드, 오류는 남지 않았습니다. 정확한 네이티브 추적 관측값은 후보 알파 0.24982601806664323, 최종 알파 0.23396891713258391이며 카메라가 2.2배(표시 라벨 2.2x)로 이징 중이던 시점의 양수 값입니다. 정확히 2.2에서 0.25인 것은 순수 함수로 별도 검증했습니다. 정확한 해시와 검증 근거는 아래에 기록했습니다.

최초 새 작업 드라이버는 리셋 줌을 실제값 1.35가 아닌 1로 잘못 가정해 실제 알파 0.598958에서 틀린 기대값 .2708과 맞지 않아 중단됐고, 엄격히 종료한 뒤 실패 기록을 유지했습니다. 이후 소스를 근거로 QA 기대 산술만 바로잡았고 제품 코드는 바꾸지 않았습니다. 네이티브 추적 관측값은 카메라 이징 중의 값이므로 정확한 0.25 안정 알파가 실제 네이티브에서 관측됐다고 주장하지 않습니다. 새 도착이나 항해 완료 인증은 없고 이전 5분 항해 증거는 과거 기록일 뿐입니다. 스크린샷, 물리적 OS 입력, 사용자 프로필·설정 변경은 없었습니다. 제외된 나머지 7개 아카이브/데모 삭제는 보존했고, 이 로컬 담당자는 클라우드·push·install을 하지 않았습니다. 사람의 학습·재미·미감·오디오·전체 캠페인·온라인·플랫폼 인증은 하지 않았으며 기존 저해상도 land PNG 한계도 그대로입니다.

EXE 7d4585f0bc70941eaa300c508bc7c05a12ee844b66e6d2faf122b3c693748a09 / ASAR db0c14106b9fbea42ac8707bbf288a8444ab969dceac83faecacc0966be6dd10
근거: D:\CodexBuilds\tasks\presentation-implementation-20261205\git-drive-20261206\02-new\root-closeout-check.json
