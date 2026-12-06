# 2026-11-05 항구 화면 참고 자료 검토

역할: 코드·문서 구현은 로컬 Claude Code, 조사·신규 원화·독립 QA는 Codex. 코드와 문서 변경은 사용자 직접 요청에 따름.
상태: v1.8.10 최종 검증 완료(2026-11-06). 근거: [verification-harbor-art-20261106.json](../verification-harbor-art-20261106.json). 아래 2026-11-06 구현 메모의 "QA·패키징 전"은 당시 기록이다.

## 출처

| 출처 | 검토 방식 |
|---|---|
| [Ubisoft News — Anno 공식 UI 인터뷰](https://news.ubisoft.com/en-gb/article/6xDLQxuay1FASfTGQyquJl) | 공식 기사 본문 읽음 |
| [Het Scheepvaartmuseum — Charting the Sea](https://www.hetscheepvaartmuseum.com/whats-on/exhibitions/charting-the-sea) | 전시 설명문과 1677 Blaeu 해도 이미지 직접 확인 |
| `src/assets/painted/art-direction-v2.json`, `fleet-harbor-v2.png` | 내부 스타일 기준(authority) |

## 채택/거부 매트릭스

| 출처 | 채택 | 거부 |
|---|---|---|
| Anno UI 인터뷰 | 더 분명한 대비와 배치, 항로 결정을 단계로 나눠 보여주기 | UI 복제, 추가 필수 설정 단계 |
| Charting the Sea / Blaeu 1677 | 바다·해안·지명 위계, 바랜 종이·황동 톤 | 게임 지도 위 촘촘한 항법선·장식. 역사 해도 픽셀은 포함하지 않음 |
| 내부 art-direction-v2 / fleet-harbor-v2 | 유화·과슈 질감, 페트롤/아이보리/황동 팔레트 | — |

## 신규 원화 범위

- `harbor-regions-v3`: 6지역 항구 분위기 원화(2×3). 실제 지명 항구 재현이 아니며 역사 고증은 인증하지 않음.
- 기존 선박·초상·지도 원화는 유지. 원 상업 자산은 복사하지 않음.
- 생성 프롬프트와 참고 정보: `src/assets/painted/harbor-regions-v3.json`.

## 구현 메모 (2026-11-06)

- 03 시세창·04 거래소를 `HarborDialog`(네이티브 `<dialog>` showModal)로 감쌈: 배경 inert·Tab 격리, Esc·배경 클릭 닫기, 닫을 때 연 요소로 초점 복귀. 내부 패널의 중첩 role=dialog 제거.
- 03 목적지 확인(판매 비교·확정 버튼)을 차트 앞으로 이동해 800×650 첫 화면에서 보이게 함. 문구·계산 변경 없음.
- 상태: 구현만 완료, 최종 QA·패키징 전.


## 2026-11-09 World of Warships 참고 검토 (제안, 미구현)

- 사용자 요청: World of Warships에서 참고할 요소 확인 및 Pioneer 개선점 제안. 코드/EXE 변경 승인으로 해석하지 않음. 소스와 최종 메타데이터는1.9.9 재확인.
- 직접 읽음: 공식 Graphics Update Review (과거0.10.10 전후 개발 설명, 현재 최신빌드 재현 아님), Wargaming wiki Ship:Port. 직접 이미지 확인: 2020 Hashidate 항구 화면과 Steam 공식 Tallinn 항해/전투 스크린샷. 게임 설치/직접 플레이/영상 전체 재생 없음.
- 출처: https://worldofwarships.com/en/news/general-news/graphics-update-review/ ; https://wiki.worldofwarships.com/Ship:Port ; https://www.bbstars.work/entry/2020/08/30/151626 ; https://store.steampowered.com/app/552990/World_of_Warships/
- 확인 이미지: https://cdn-ak.f.st-hatena.com/images/fotolife/b/bb_stars_wows/20200827/20200827151622.jpg ; https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/552990/ss_8990d9fd30856d58173731ee116a5b2f6410332c.1920x1080.jpg?t=1735297913
- 채택 제안1: 수면의 큰 명암/중간 물결/작은 반짝임을 분리하고 해역·날씨에 따른 색/거품 밀도 변화. 밝은 파도 반복무늬보다 배와 방향을 읽게 하는 낮은 대비의 움직임. 현재 VoyageAtmosphere는95개 곡선 하이라이트와 항적이 있으므로 추가가 아니라 재설계/보강.
- 채택 제안2: 선수 V자 물살·선체 옆 거품·선미 확산 항적 구분. 속도/선박 크기에 따라 폭·길이·발생량, 정박 때 서서히 소멸. 바다 효과는 canvas, 배/선원은 기존 스프라이트 스위칭 유지.
- 채택 제안3: ShipGallery에서 선택배 원화를 크게, 주변에는 비교 적재량/속도/유지비만 우선. 기존 상시 선단 유지, 하단 캐러셀 전면복사는 지도높이를 줄여 제외.
- 채택 제안4: 입항 항구의 지역별 원화와 전경 선박·물결·등불로 짧은 깊이감 연출. 강제카메라/전체화면모달 대신 기존 인게임 입항영역 안에서 선택적으로.
- 채택 제안5: 현재배/목적지/도착예상/화물 중심 HUD 위계. 출항 또는 거래를 현재 맥락의 주버튼 하나로 강조하되 기존 상단 기능 직접 접근 유지.
- 비교: 기존 Port Royale4 기반 세계지도·선단 병렬 방향 유지. WoWS는 물과 배 접촉/선박 전시 원칙의 보조 레퍼런스. 현대 군함·전투조준경·다수 이벤트/과금배너·별도3D관람화면·상업자산복사 제외.
- 권고 순서: 수면+항적 시범해역 → 큰 선박 선택 → 입항 깊이감 → HUD 위계. 지도줌 흐림은 별도 고해상도 지역원화/다중해상도 타일 작업이 필요하며 물효과나 반복재질만으로 해결된다고 주장하지 않음.

### 2026-11-09 적용
2026-11-09 v1.10.0 World of Warships 참고 적용. 세계지도/상시선단/유화풍/사진참고NPC/한문장비차단대화 유지. 02 수면은 세계좌표 기반 큰 물결·깨진 잔물결·반짝임과 해역/날씨 색조. 선박 주변은 선수압력파·선체옆거품·선미확산/이력항적으로 분리,크기·관측이동속도 반영,정박뒤서서히소멸. 배/선원 스프라이트 유지. 항해요약은우상단 목적지/기존실제계산ETA/화물/날씨. 선박선택은큰원화와적재·속도·정원비교. 입항은기존지역항구원화/항구실루엣/전경배/수면겹침,별도3D/강제카메라없음. 상업자산복사/새에셋생성없음. 지도2.2배원화흐림은별도미해결. 사용자의직접적용요청으로Codex구현. 웹실제런던출항·3화면·79테스트·빌드통과,일시정지수면픽셀동일/고정카메라reduced-motion수면픽셀동일.최종EXE및입항후속검증예정.
