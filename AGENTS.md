# Pioneer 작업 규칙

## 빌드 및 실행파일 배치

지시사항 수행 완료 후 반드시 아래 순서로 실행한다.

### 빌드 명령어

```bash
# 1. Vite 빌드
cd C:/Development/2_Pioneer && npm run build

# 2. dist를 Electron 프로젝트로 복사
Remove-Item -LiteralPath C:/temp/pioneer-electron/dist -Recurse -Force
New-Item -ItemType Directory -Path C:/temp/pioneer-electron/dist | Out-Null
Copy-Item -Path C:/Development/2_Pioneer/dist/* -Destination C:/temp/pioneer-electron/dist -Recurse -Force

# 3. Electron 패키징
cd C:/temp/pioneer-electron && npm run dist
```

### 실행파일 배치
- 빌드 출력: `C:/Development/2_Pioneer/release/Pioneer_v{버전}_portable.exe`
- 루트에도 동일하게 배치: `C:/Development/2_Pioneer/Pioneer_v{버전}_portable.exe`
- 이전 버전 루트 파일은 삭제

### 버전 관리
- `C:/temp/pioneer-electron/package.json`의 `version` 및 `portable.artifactName` 수동 업데이트

## 기획서 최신화

기능 추가/변경 후 반드시 업데이트:
- `docs/Pioneer_기획서.md`
- `docs/Pioneer_기획서.html`

## 실행파일 단일 배치 — 2026-11-03 사용자 요청
- 사용자가 최신 변경을 실행파일에 반영하도록 직접 요청했다. 과거 C:/temp/pioneer-electron 복사와 루트/release 중복 보관 지시는 이 절로 대체한다.
- 현재 소스의 `npm run dist`가 웹 빌드 후 `scripts/package-single.cjs`로 공통 배치기를 호출한다. Electron 진입점은 `electron/main.cjs`다.
- 최종 실행파일은 `D:/CodexOutputs/Pioneer/Pioneer.exe` 한 곳에 하나만 둔다. 버전과 SHA-256은 같은 폴더의 `current-release.json`에 기록한다.
- 빌드 작업 위치는 `D:/CodexBuilds/current/Pioneer`다. 패키징·무결성 검사가 성공한 뒤 최종본을 교체하며 실패 시 이전 최종본을 보존한다.
- 공통 도구는 `C:/work/project-resume/tools/package-electron.cjs`, `game-release.cjs`다. 자동 업로드와 게시를 하지 않는다.
- 단순 검사는 개발 모드/웹 빌드를 사용한다. 런타임 보조 EXE와 사용자 저장 데이터는 중복 portable로 취급하지 않는다.


## 게임 레퍼런스 공통 규칙 — 2026-11-06 사용자 확정

- 플레이·아트·UI 개선 레퍼런스는 항상 실제 게임으로 선정한다. 해도·박물관·회화 등 비게임 자료로 대체하지 않는다.
- 참고 게임명, 직접 확인한 화면/플레이 구간과 출처, 플레이·아트·UI별 채택/제외 요소를 기존 기획·디자인 기록에 남긴다. 가능하면 관련 게임 둘 이상을 비교하며, 미확인 자료를 실제 검토했다고 주장하지 않는다.
- 기존 게임의 핵심 경험과 아트 정체성을 보존하고 상업용 자산은 무단 복사하지 않는다. 이전 비게임 참고 기록은 보존하되 다음 해당 화면 개선에서 게임 기준으로 재검토한다. 이번 규칙 반영은 기존 아트 재검증 완료가 아니다.
- 상세 기준: `C:/Users/bada/AI-WORK-RULES.md`의 `Game references must be actual games`. 이 사용자 최신 결정은 이전 참고 방향보다 우선한다. 기존 코드·저장·동시 작업은 유지한다.
