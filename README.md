# 율이의 판타지 영단어 퀘스트

`npm test`는 핵심 게임과 공성전 회귀 테스트를 실행합니다. 관련 기능을 수정했을 때만 `npm run test:all`로 월드·보스·보상·장비 검증을 실행합니다. 월드 11만 확인하려면 `npm run test:world11`을 사용합니다. 월드 8~10 일반 몬스터는 `scripts/verify-story-monsters.mjs`에서 공통 검증하며, 콘텐츠 데이터 검증은 빌드의 생성기가 담당합니다. 브라우저·네트워크·운영 DB 검증은 자동 실행하지 않습니다. 배포 전에는 별도로 `npm run build`를 실행합니다.

영단어 퀴즈에 **판타지 RPG 캐릭터, 코인, 콤보, 상점, 현실 보상, 랭킹**을 결합한 가족용 영어 학습 게임입니다.

단순히 문제를 맞히는 것에서 끝나지 않고, 캐릭터를 만들고 스테이지에 반복 도전하면서 코인을 모아 아이템을 구매하거나 실제 보상을 신청할 수 있도록 구성했습니다.

- 플레이: https://heojoon.github.io/english-word-card-game/
- Repository: https://github.com/heojoon/english-word-card-game
- Frontend: GitHub Pages 정적 웹앱
- Android 테스트 APK: https://github.com/heojoon/english-word-card-game/releases/tag/android-v1.0.2-beta.3
- Backend / DB: Supabase

### Android 하이브리드 앱

동일한 웹게임을 Capacitor 8 기반 네이티브 Android 앱으로 빌드할 수 있습니다. 앱 ID는 `com.wordoria.crystalquest`이며 Android 7(API 24) 이상을 지원합니다.

```bash
npm install
npm run android:sync
npm run android:open
```

디버그 APK 또는 Play Store용 App Bundle 빌드:

```bash
npm run android:debug
npm run android:bundle
```

로컬 Android 빌드에는 JDK 21, Android Studio와 Android SDK 36이 필요합니다. `main`에 Android 관련 변경을 푸시하면 GitHub Actions의 **Android build** 워크플로가 디버그 APK를 14일간 아티팩트로 제공합니다.

현재 공개 테스트용 APK:

- Release: https://github.com/heojoon/english-word-card-game/releases/tag/android-v1.0.2-beta.3
- Direct APK: https://github.com/heojoon/english-word-card-game/releases/download/android-v1.0.2-beta.3/app-debug.apk
- SHA-256: `6c152481e9b8183b3eb6d2ebdfb4f92fb4ee336007745110628f47ab3d7cde3e`

이 APK는 debug signing으로 만든 직접 설치/테스트용 빌드입니다. Play Store 배포에는 release keystore, 서명 설정, AAB 생성, Play Console 등록이 별도로 필요합니다.

네이티브 앱에서는 다음 동작이 추가됩니다.

- 앱 시작 시 배포된 최신 스테이지 카탈로그를 확인하며, 실패하면 APK에 포함된 기본 스테이지로 실행
- Supabase에서 받은 아이템 정보와 GitHub Pages의 최신 아이템 이미지를 사용하므로 콘텐츠 업데이트에 APK 재설치 불필요
- Android 물리 뒤로가기: 모달 닫기 → 전투 일시정지 → 홈 이동 → 앱 종료
- 앱이 백그라운드로 이동할 때 전투 타이머 자동 일시정지
- 정답, 오답, 보물 획득 시 네이티브 햅틱 피드백
- 세로 화면 고정과 노치/시스템 바 안전 영역 대응
- Crystal Quest 전용 런처 아이콘과 스플래시 화면
- 앱 내부 `localhost`와 개발용 로컬 DB를 구분해 운영 Supabase HTTPS 사용

### Crystal Quest 정식 화면

메인 `/` 화면은 승인된 Crystal Quest 시안을 실제 게임 데이터와 연결한 버전입니다.

- 홈 / 장비 / 던전 / 전투 / 결과 / 상점의 모바일 우선 화면 전환
- Supabase 플레이어, 캐릭터, 코인, 인벤토리, 보상 신청, 기록 연동
- Stage 1~7 실제 단어 전체를 사용하는 양방향 4지선다 전투
- 직업 특성, 슬롯별 장비, 클리어 보물상자, 발음, 일시정지, 키보드 입력
- 로컬 DB 없이 UI를 체험할 때는 `/?demo=1` 사용

### 독립 플레이 시안

`playable-preview.html`은 승인된 1번 홈 화면을 실제 클릭 흐름으로 확장한 독립 HTML 시안입니다. 정적 서버에서 `/playable-preview.html`을 열면 됩니다.

- 홈 / 장비 / 던전 / 상점 전환, 직업별 남녀 8종 선택
- 더미 구매, 크리스털 잔액, 장착 외형, 현실 보상 신청
- 3개 던전과 각각 3개 스테이지, 공통 5문제 체험 전투, 일시정지, 발음, 정답/오답/시간 초과, 보물상자와 기록
- 상태는 `wordoria-playable-preview-v1` 키로 브라우저에 저장됩니다. 기존 게임 및 원격 DB 데이터와 연결하지 않습니다.
- 우측 상단 지갑에서 시안용 크리스털 충전, 페이지 아래에서 초기화 가능

장비는 SVG/CSS 레이어, 전투는 간단한 이동·피격 연출을 사용하는 인터랙션 시안입니다. 실제 애니메이션 리소스와 운영 게임 로직을 대체하지 않습니다.

---

## 1. 게임 기획

### 핵심 목표

1. 영단어 문제 풀이를 짧고 반복 가능한 게임으로 만든다.
2. 한 문제라도 틀리면 종료되는 서바이벌 방식으로 집중도를 높인다.
3. 캐릭터 성장과 코인 보상을 통해 반복 학습 동기를 만든다.
4. 획득한 코인은 아바타 아이템 또는 가족이 정한 현실 보상으로 사용할 수 있게 한다.
5. 스테이지를 여러 번 도전할 수 있게 하고 클리어 타임과 기록 경쟁 요소를 제공한다.

기본 플레이어는 `율이`, `아빠`, `손님`이며, 시작 화면의 **유저 추가** 버튼으로 가족 구성원을 더 등록할 수 있습니다.

추가한 유저 이름은 현재 브라우저에 저장됩니다. 해당 유저로 캐릭터를 만들면 기존 `game_characters.player` 구조를 통해 Supabase에도 연결되며, 다른 기기에서는 저장된 캐릭터를 기준으로 유저 목록을 다시 불러옵니다.

---

## 2. 현재 구현된 게임 규칙

### 문제 진행

- 각 스테이지의 단어 순서는 플레이할 때마다 무작위로 섞입니다.
- 각 문제는 다음 두 방식 중 하나로 무작위 출제됩니다.
  - **영어 → 한글 뜻**
  - **한글 뜻 → 영어**
- 객관식 4지선다입니다.
- 오답 보기는 가능한 한 품사와 철자/길이가 비슷한 단어를 우선 배치합니다.
- 한글 뜻에는 `[명]`, `[동]`, `[형]`, `[부]`, `[숙어]` 등의 품사가 함께 표시됩니다.

### 서바이벌 규칙

- 문제당 제한 시간은 **5초**입니다.
- 한 문제라도 틀리면 즉시 `GAME OVER`입니다.
- 제한 시간 안에 답하지 못해도 즉시 `GAME OVER`입니다.
- 실패한 스테이지도 횟수 제한 없이 다시 도전할 수 있습니다.
- 스테이지를 클리어하려면 모든 문제를 맞혀야 합니다.

### 영어 발음

브라우저의 Web Speech API를 사용합니다.

- 영어 문제가 표시될 때 `🔊` 버튼으로 발음을 들을 수 있습니다.
- **영어 → 한글** 문제에서 정답을 맞혀도 해당 영어 단어가 자동 발음됩니다.
- **한글 → 영어** 문제에서 정답 영어를 선택해도 자동 발음됩니다.
- 기본 발음 언어는 `en-US`입니다.

---

## 3. 코인 시스템

현재 코인 지급 규칙은 아래와 같습니다.

| 조건 | 지급 코인 |
| --- | ---: |
| 정답 1문제 | +1 |
| 5문제 연속 정답마다 | +1 |
| 스테이지 완전 클리어 | +10 |

콤보 보너스는 `5, 10, 15, 20, 25 ...`번째 연속 정답에서 각각 1코인씩 추가됩니다.

계산식은 다음과 같습니다.

```text
획득 코인 = 정답 수 + floor(정답 수 / 5) + 클리어 보너스
```

클리어 보너스는 스테이지를 완전히 클리어했을 때만 10코인이 추가됩니다.

예시:

```text
7문제 정답 후 실패
= 정답 7 + 5콤보 1
= 8코인

30문제 스테이지 클리어
= 정답 30 + 콤보 6 + 클리어 10
= 46코인
```

GAME OVER가 되어도 종료 전까지 맞힌 문제의 **정답 코인 + 콤보 코인**은 지급됩니다.

클리어 타임의 개인 최고기록 및 스테이지 최고기록은 계속 저장/랭킹에 활용하지만, 현재는 최고기록 자체에 별도 코인을 지급하지 않습니다.

---

## 4. 캐릭터 시스템

게임 시작 전에 플레이어별 캐릭터를 만들고 선택합니다.

현재 직업은 4종입니다.

| Class | 표시명 | 남성 이미지 | 여성 이미지 |
| --- | --- | --- | --- |
| `warrior` | 전사 | `assets/avatars/warrior.webp` | `assets/avatars/variants/warrior-female.webp` |
| `mage` | 마법사 | `assets/avatars/mage.webp` | `assets/avatars/variants/mage-female.webp` |
| `pugilist` | 권투사 | `assets/avatars/variants/pugilist-male.webp` | `assets/avatars/pugilist.webp` |
| `ranger` | 궁수 | `assets/avatars/variants/ranger-male.webp` | `assets/avatars/ranger.webp` |

캐릭터 생성 시 다음을 선택합니다.

- 캐릭터 이름
- 직업
- 외형 (남성/여성)
- 오라 색상

오라 색상은 현재 보라, 빨강, 파랑, 초록, 금색을 지원합니다.

각 직업은 남성/여성 기본 외형을 하나씩 제공합니다. 생성 화면에서 선택한 외형은 캐릭터 카드와 문제 풀이 화면의 미니 아바타까지 동일하게 유지됩니다.

캐릭터별로 다음 정보가 독립적으로 관리됩니다.

- 이름
- 플레이어
- 직업
- 외형 (`avatar_variant`)
- 오라 색상
- 보유 코인
- 장착 아이템
- 플레이 기록
- 스테이지별 클리어 타임

---

## 5. 상점 / 보상 시스템

코인으로 두 종류의 상품을 사용할 수 있습니다.

### 아바타 아이템

현재 구현 예시:

- 황금 왕관
- 불꽃 망토
- 별빛 오라
- 천사 날개

구매한 아바타 아이템은 인벤토리에 저장되고 캐릭터에 장착할 수 있습니다.

`보랏빛 결정 궁수`는 여성 궁수 전용 스킨입니다. 상점 가격은 2,000 크리스털이며, 여성 궁수 캐릭터로만 구매하고 `Skin` 장비 슬롯에 장착할 수 있습니다. 장착하면 기본 초상화 대신 스킨 외형이 홈·장비·전투에 적용됩니다.

`설원 결정 스나이퍼`는 여성 스나이퍼 전용 스킨이며 가격은 400 크리스털입니다. 상점의 `스킨` 탭에서 구매한 뒤 장비함에서 장착·해제할 수 있습니다. 홈·캐릭터 선택·장비에는 허벅지 위쪽 프로필을, 전투에는 전용 SD 대기 2프레임·사격 6프레임·피격/쓰러짐 3프레임을 사용합니다.

현재 일부 아이템은 아이콘 형태로 캐릭터에 표시되며, 향후 실제 캐릭터 이미지 위에 장비가 시각적으로 합성되는 방식으로 확장할 예정입니다.

### 현실 보상

현재 구현 예시:

- 소원권 1회 (계정당 하루 최대 6장, 한국시간 자정 초기화)

현실 보상은 구매 즉시 지급되는 방식이 아닙니다.

```text
코인 사용 → 교환 신청 → 보호자 승인 대기 → 실제 지급
```

`reward_redemptions` 테이블에 신청 내역과 상태를 저장합니다.

상태 예시:

- `pending` : 승인 대기
- `approved` : 승인
- `fulfilled` : 지급 완료
- `cancelled` : 취소

---

## 6. 스테이지 구성

현재 Stage 1 ~ Stage 7까지 구현되어 있습니다.

| Stage | 구성 | 문제 수 |
| --- | --- | ---: |
| Stage 1 | Day 11 · 12 | 60 |
| Stage 2 | 영단어 세트 | 50 |
| Stage 3 | Day 01 + Unit 01 | 51 |
| Stage 4 | Day 14 + Unit Words | 54 |
| Stage 5 | Day 15 + Unit 02 | 55 |
| Stage 6 | Day 15 | 30 |
| Stage 7 | Day 02 (031~060) | 30 |

단어 데이터 형식은 다음과 같습니다.

```js
['declare', '동', '선언하다, 표명하다']
```

기본 스테이지 데이터는 `stages.js`, Stage 6~7 데이터는 각각 `stage6.js`, `stage7.js`에 분리되어 있습니다.

새 스테이지 추가 시 동일한 구조로 `window.QUIZ_STAGES`에 등록하면 게임과 랭킹 UI가 자동으로 스테이지를 인식합니다.

### APK 재설치 없는 콘텐츠 배포

스테이지 파일을 추가하거나 수정한 뒤 아래 명령으로 원격 카탈로그를 생성하고 `main`에 배포합니다.

```bash
npm run build:content
git add stages.js stage*.js content/catalog.json
git commit -m "feat: update game content"
git push origin main
```

자동 업데이트 기능이 포함된 APK를 한 번 설치한 이후에는 앱을 다시 열 때 최신 `content/catalog.json`을 확인합니다. 네트워크 오류, 잘못된 형식, 5초 초과가 발생하면 APK에 포함된 스테이지로 안전하게 되돌아갑니다.

아이템 이름·가격·능력치·활성 상태는 기존처럼 Supabase `shop_items`를 배포하면 바로 반영됩니다. `art_path`가 `assets/items/...` 형태인 아이템 이미지는 Android 앱에서 GitHub Pages의 최신 파일을 사용하므로, 이미지 파일을 같은 경로로 `main`에 배포하면 APK 교체 없이 갱신됩니다. 외부 HTTPS 이미지 URL도 그대로 사용할 수 있습니다.

---

## 7. 클리어 타임 / 랭킹

각 문제에 답하는 실제 소요 시간을 누적하여 클리어 타임을 계산합니다.

정답 후 다음 문제로 넘어가는 연출 대기시간은 클리어 타임 계산에서 제외합니다.

현재 다음 데이터를 제공합니다.

- 선택한 Stage의 캐릭터별 최고 기록
- 클리어 타임 비교
- 캐릭터별 보유 코인 랭킹
- 플레이어별 Stage 최고 기록
- 최근 플레이 기록
- 게임별 획득 코인

스테이지는 무제한 재도전할 수 있으므로 이전 기록보다 빠른 클리어 타임을 계속 노릴 수 있습니다.

---

## 8. 기술 구성

### Frontend

프레임워크 없이 정적 HTML/CSS/JavaScript로 구성되어 있습니다.

```text
Browser
 ├─ index.html
 ├─ stages.js / stage6.js / stage7.js
 ├─ remote-content.js / content/catalog.json
 ├─ crystal-game.js
 ├─ mobile/native-entry.js
 ├─ native-bridge.js
 ├─ playable-preview.css / crystal-game.css
 └─ assets/avatars/*.webp
```

주요 브라우저 기능:

- Web Speech API
- `SpeechSynthesisUtterance`
- `performance.now()` 기반 제한시간/클리어타임 계산
- `localStorage`에는 선택한 캐릭터 ID 등 일부 UI 상태만 저장

핵심 게임/캐릭터/코인 데이터는 Supabase에 저장됩니다.

### Android Native Shell

Capacitor 8로 동일한 `dist/` 웹 번들을 Android WebView에 싣습니다.

```text
Capacitor Android
 ├─ capacitor.config.json
 ├─ mobile/native-entry.js
 ├─ native-bridge.js
 └─ android/
```

`mobile/native-entry.js`는 네이티브 환경에서만 로드되는 브리지 코드입니다. 앱 상태 변경, Android 뒤로가기, 햅틱 피드백을 처리하고 웹 브라우저에서는 기존 정적 게임처럼 동작합니다.

### Backend

별도의 애플리케이션 서버 없이 Supabase의 PostgreSQL + REST/RPC를 사용합니다.

```text
GitHub Pages
     ↓
Supabase REST API / RPC
     ↓
PostgreSQL
```

브라우저에는 Supabase **publishable key**만 사용하며 service-role/secret key는 포함하지 않습니다.

---

## 9. 주요 파일

```text
.
├── index.html
├── crystal-game.js
├── crystal-game.css
├── mobile/
│   └── native-entry.js
├── android/
│   ├── app/
│   └── gradlew
├── capacitor.config.json
├── package.json
├── playable-preview.css
├── stages.js
├── stage6.js
├── stage7.js
├── remote-content.js
├── content/
│   └── catalog.json
├── assets/
│   └── avatars/
│       ├── warrior.webp
│       ├── mage.webp
│       ├── pugilist.webp
│       └── ranger.webp
├── .nojekyll
└── README.md
```

### `index.html`

- 메인 UI
- 캐릭터 생성 모달
- 상점 모달
- 문제 / 결과 / 랭킹 화면
- 모바일 반응형 CSS

### `crystal-game.js`

- 게임 진행 로직
- 5초 타이머
- 서바이벌 판정
- 발음
- 콤보 / 코인 UI
- Supabase REST/RPC 연동
- 캐릭터 관리
- 상점 / 장착
- 최근 기록 / 랭킹
- 직업 특성 / 보물상자
- 슬롯별 장비 외형

### `stages.js`, `stage6.js`, `stage7.js`

- 영단어 데이터
- Stage 메타데이터

### `remote-content.js`, `content/catalog.json`

- Android 앱 시작 시 최신 스테이지 카탈로그 확인
- 형식 검증 후 APK 기본 스테이지를 원격 데이터로 교체·추가
- 원격 콘텐츠 실패 시 번들 데이터로 자동 복구

### `avatar-art.js`

- 전사 / 마법사 / 권투사 / 궁수 이미지 적용
- 캐릭터 생성 화면 이미지
- 캐릭터 카드 이미지
- 게임 화면 미니 아바타 이미지

### `mobile/native-entry.js`

- Capacitor App/Haptics 플러그인 연결
- Android 물리 뒤로가기 처리
- 앱 백그라운드 진입 시 전투 일시정지
- 정답, 오답, 보상 이벤트 햅틱 피드백

### `capacitor.config.json`, `android/`

- Android 앱 ID와 앱 이름 설정
- `dist/` 웹 번들을 네이티브 앱 자산으로 동기화
- Android 런처 아이콘, 스플래시, 화면 방향, WebView 설정

---

## 10. Supabase 데이터 모델

현재 핵심 테이블은 다음과 같습니다.

### `game_characters`

캐릭터와 현재 코인 잔액을 관리합니다.

주요 컬럼:

```text
id
player
name
class
accent
coins
equipped_item_id
created_at
```

### `game_scores`

매 게임 결과를 저장합니다.

```text
id
player
stage
correct
total
cleared
character_id
duration_ms
coins_earned
created_at
```

### `coin_ledger`

코인 변동 내역을 장부 방식으로 저장합니다.

현재 주요 적립 사유:

```text
question_reward
combo_bonus
stage_clear_bonus
```

구매/교환 시 차감 내역도 저장됩니다.

### `shop_items`

상점 상품 정보를 저장합니다.

```text
id
code
name
category
price
icon
description
repeatable
active
```

### `character_inventory`

캐릭터가 구매하거나 아이템 상자에서 받은 장비·펫·스킨을 저장합니다. 같은 아이템을 여러 번 구매하거나 다시 획득할 수 있으며, 인벤토리 한 행은 한 개를 뜻합니다. 장비함에서는 같은 아이템을 한 카드로 합쳐 이미지 오른쪽 아래에 `x2`, `x3`처럼 총수량을 표시합니다. 능력치와 펫 효과는 장착 슬롯에 따라 적용되므로 보유 수량만으로 중첩되지 않습니다. 같은 상자의 재수령과 완료한 Story 스테이지의 재플레이 보상 제한은 유지합니다.

보유 아이템 팝업에서 장착 버튼 오른쪽의 `판매하기`를 누르면 한 개를 판매하고 현재 구매가의 1/5(소수점 버림)을 크리스털로 받습니다. 여러 개 중 하나를 팔면 장착을 유지하고 마지막 한 개를 팔면 장착을 자동 해제합니다. 포션은 가방 수량부터 판매하고, 가방에 없으면 장착 포션 한 개를 판매합니다. 서버 `sell_owned_item` RPC가 캐릭터 소유권 확인, 수량 차감, 지갑 지급과 장부 기록을 한 트랜잭션으로 처리합니다.

### `reward_redemptions`

현실 보상의 교환 신청과 처리 상태를 저장합니다.

---

## 11. Supabase RPC

### `award_game_result`

게임 종료 시 서버에서 결과와 코인을 한 번에 처리합니다.

서버에서 직접 계산하므로 브라우저가 최종 코인 금액을 임의로 전달하지 않습니다.

처리 내용:

1. 캐릭터 확인
2. 정답 수 / 클리어 여부 검증
3. 정답 코인 계산
4. 5단위 콤보 보너스 계산
5. 클리어 +10 계산
6. `game_scores` 저장
7. `game_characters.coins` 증가
8. `coin_ledger` 기록
9. 최고 클리어타임 여부 계산

### `purchase_shop_item`

- 코인 잔액 검증
- 아이템 구매 또는 현실 보상 교환 신청
- 코인 차감
- 인벤토리 / 교환신청 / 코인장부 기록

### `equip_avatar_item`

보유한 아바타 아이템을 현재 캐릭터에 장착합니다.

---

## 12. 데이터 보안

현재 핵심 Supabase 테이블에는 RLS(Row Level Security)가 활성화되어 있습니다.

브라우저에는 공개 사용을 전제로 하는 publishable key만 포함되어 있습니다.

다만 현재 게임 플레이 화면은 가족용 프로토타입 성격으로 기본 유저와 직접 추가한 닉네임을 선택하는 구조다. 교사용 `map-creator.html`은 AI 호출 비용과 학습 원본을 보호하기 위해 별도의 Supabase Auth 로그인을 요구한다.

### 게임 대문과 로그인

`index.html`의 대문 화면은 Supabase 아이디·비밀번호 로그인/회원가입과 `손님으로 시작` 입장을 제공한다. 신규 아이디는 정규화 후 SHA-256 기반 내부 인증 주소로 변환되며, 이메일 인증 없이 가입 즉시 로그인된다. 내부 주소는 UI에 노출하지 않고 실제 연락용 이메일은 향후 프로필 정보로 별도 등록한다. 이전에 만든 이메일 계정은 기존 이메일로 계속 로그인할 수 있다. 로그인 세션은 Supabase JS가 브라우저에 유지하며, Guest 선택은 현재 브라우저 탭의 `sessionStorage`에만 유지된다. 이 단계의 인증은 게임 입장 게이트이며, 기존 닉네임 기반 캐릭터·점수·재화의 소유권은 아직 `auth.uid()`와 연결되지 않았다.

대문 배경은 다음 안정 경로를 사용한다. 이후 동일 파일만 교체하면 HTML이나 CSS 변경 없이 배경을 갱신할 수 있다.

```text
assets/ui/crystal-quest/title/title-screen.webp
```

배경 경로와 우측 하단 배포 버전은 `app-config.js`에서 관리한다. 인증 UI를 변경한 뒤에는 `npm run build:auth`로 `title-screen.js`를 다시 생성한다.

외부 공개 서비스로 확장할 경우 다음 작업이 필요합니다.

- Supabase Auth 적용
- 사용자별 캐릭터 소유권 연결
- RLS 정책을 `auth.uid()` 기준으로 강화
- 현실 보상 승인용 보호자/관리자 화면 분리
- 관리자 전용 상품 등록/수정 권한 구성

### AI 단어장 OCR / 월드 공방

`map-creator.html`에서 Admin 또는 Teacher가 월드를 만들고, 영어 단어와 한글 뜻으로 구성된 단어장 사진을 업로드할 수 있다. 원본은 private `word-source-images` bucket에 임시 저장되고 `process-map-ocr` Edge Function이 Gemini API의 이미지 입력과 Structured Outputs로 단어 쌍을 추출한다. 결과는 항상 검수 초안으로 저장되며 제작자가 수정한 뒤 공개한다.

로컬 함수 secret 파일 `supabase/functions/.env`를 만들되 커밋하지 않는다.

```dotenv
GEMINI_API_KEYS=교체한_Gemini_API_키_1,교체한_Gemini_API_키_2
GEMINI_REVIEW_MODEL=gemini-2.5-flash-lite
GEMINI_REVIEW_RPM=12
OCR_DAILY_LIMIT=20
```

로컬 실행:

```bash
npm run build:creator
npm run dev
```

로컬 프런트엔드에서도 운영 DB와 운영 OCR Edge Function만 사용한다.

처음 가입한 계정은 Student로 생성된다. 프로필 이메일 인증을 완료하면 Student 또는 Teacher를 직접 선택할 수 있고, `heojoon48@gmail.com` 인증 계정은 Admin으로 고정된다.

프로필 인증 메일은 Resend를 사용하는 `verify-profile-email` Edge Function에서 발송한다. 운영 배포 전 Resend에서 발신 도메인을 인증하고 다음 secret을 설정한다.

```dotenv
RESEND_API_KEY=re_...
WORDORIA_EMAIL_FROM=Wordoria <verify@your-domain.example>
```

원격 배포 시 migration 적용 후 함수와 secret을 별도로 배포한다.

```bash
supabase db push --linked --dry-run
supabase db push --linked
supabase secrets set --env-file supabase/functions/.env --project-ref <project-ref>
supabase functions deploy process-map-ocr --project-ref <project-ref>
supabase functions deploy verify-profile-email --project-ref <project-ref>
```

Gemini 키와 Supabase secret/service-role 키는 브라우저 번들, Android 번들, GitHub Actions 로그에 포함하지 않는다. `GEMINI_API_KEYS`의 여러 키는 인증 장애 시 순차 대체용이며 Gemini 사용량 제한은 API 키가 아니라 Google Cloud 프로젝트 단위로 적용된다.

---

## 13. 로컬 개발 및 배포

### 로컬 개발

로컬 프런트엔드는 다음 명령으로 시작합니다.

```bash
npm run dev
```

브라우저에서 `http://127.0.0.1:3000`을 열면 운영 Supabase를 사용합니다. 웹과 Android도 동일한 운영 DB만 사용하며 `?db=local`은 DB 연결을 바꾸지 않습니다.

로컬 보스 데모와 손님 모드의 브라우저 저장 상태는 운영 DB와 별개이며, 로컬 DB를 실행하지 않습니다.

### DB 배포

```bash
supabase migration list --linked
supabase db push --linked --dry-run
supabase db push --linked
```

모든 DB 변경은 migration으로 만들고 연결된 운영 DB의 이력과 dry-run을 검토한 뒤 적용합니다. 적용 후 `supabase migration list --linked`로 확인하며 로컬 DB를 실행하거나 초기화하지 않습니다.

### 프런트엔드 배포

현재 GitHub Pages로 배포합니다.

```text
main branch push
    ↓
GitHub Pages
    ↓
https://heojoon.github.io/english-word-card-game/
```

정적 파일이기 때문에 별도의 빌드 과정 없이 실행할 수 있습니다.

캐시가 남는 경우 쿼리스트링 버전을 붙여 테스트할 수 있습니다.

```text
https://heojoon.github.io/english-word-card-game/?v=YYYYMMDD-N
```

### Android 테스트 배포

Android 테스트 배포는 GitHub Actions와 GitHub Releases를 사용합니다.

```text
main branch push
    ↓
Android build workflow
    ↓
debug APK artifact
    ↓
GitHub prerelease
```

현재 테스트 릴리즈는 `android-v1.0.0-beta.1`입니다.

```text
https://github.com/heojoon/english-word-card-game/releases/tag/android-v1.0.0-beta.1
```

Play Store 운영 배포로 전환할 때는 debug APK가 아니라 release signing이 적용된 AAB를 기준 산출물로 사용합니다.

---

## 14. 향후 개발 방향

현재 기획을 기준으로 다음 기능을 확장할 수 있습니다.

- 캐릭터 레벨 / 경험치 시스템
- 직업별 스킬 및 연출
- 코인 획득 애니메이션
- 5 / 10 / 20 / 30 콤보별 시각 효과 강화
- 검, 갑옷, 지팡이, 망토 등을 실제 캐릭터 외형에 합성
- 희귀도(Common / Rare / Epic / Legendary) 아이템
- 일일 퀘스트 / 주간 퀘스트
- 연속 학습 보너스
- 보스 스테이지
- 오답 복습 전용 던전
- 보호자용 현실 선물 승인 화면
- Supabase Auth 기반 개인 계정
- 스테이지 관리용 관리자 화면
- 사진에서 단어를 추출해 신규 Stage를 추가하는 관리 흐름
- Android release signing / Play Store AAB 배포
- 푸시 알림과 앱 업데이트 안내

---

## 현재 버전 요약

이 프로젝트는 초기의 단순 영단어 카드 게임에서 현재 다음 구조의 **판타지 학습 RPG**로 확장되었습니다.

```text
캐릭터 생성
   ↓
직업 선택
   ↓
Stage 선택
   ↓
5초 서바이벌 영단어 퀴즈
   ↓
정답 / 콤보 코인 획득
   ↓
Stage Clear 보너스
   ↓
Supabase 기록 저장
   ↓
랭킹 / 최고 기록 경쟁
   ↓
상점에서 아바타 또는 현실 보상 구매
   ↓
Android APK로 직접 설치 테스트
   ↓
반복 도전
```

학습 자체는 빠르고 단순하게 유지하면서, 반복 학습의 동기를 RPG 성장과 보상 시스템으로 만드는 것이 현재 프로젝트의 핵심 방향입니다.

### 학습 레벨별 콘텐츠

- 가입 시 초등학생 또는 중학생을 선택합니다. 고등학생·일반인은 준비 중입니다. 기존 계정과 모든 기존 문제/제작 맵은 중학생입니다.
- 관리자는 My Crystal Profile에서 자신의 학습 레벨을 전환해 각 레벨의 맵을 확인할 수 있습니다. 일반 학생은 가입 후 레벨을 변경할 수 없습니다. 변경 RPC는 DB의 관리자 역할을 검증합니다.
- 서바이벌 문제와 기록은 레벨별로 분리합니다. 스토리의 시나리오·배경·클리어 기록·잠금 해제·재플레이 상태는 레벨 간 공유하며 단어장만 바뀝니다.
- 스토리 월드맵 1 `속삭이는 숲`은 기존 중학생 문제 풀을 유지하고, 초등학생은 공개된 `속삭이는 숲(7YA8)`의 day.1~day.7을 사용합니다. 해당 월드를 읽을 수 없으면 준비 중으로 표시합니다.
- 월드맵 1의 2번 스테이지는 초등학생 20문제·중학생 30문제이며, 1번 스테이지를 클리어해야 해금됩니다. 기존 기록명은 유지해 학습 레벨 간 진행도를 공유합니다.
- 스토리 월드맵 2 `크리스탈 사원 입구`는 1번 월드의 7스테이지 클리어 후 열립니다. `stage8.js`에 중학생용 `s8`–`s14`, 초등학생용 `e8`–`e14`를 별도 등록하며 각각 7개 맵, 맵당 20단어/20문제입니다. 새 지도는 `assets/story/chapter-2-crystal-temple-map.webp`를 사용합니다.
- 월드맵 2의 기록명은 `스토리 2장 <단계> · 크리스탈 사원 입구`이며 학습 레벨 접미사를 붙이지 않습니다. 새 단어장은 빌드 시 `content/catalog.json`과 Android 번들에 포함되며 서바이벌 기본 월드에는 섞지 않습니다.
- 월드맵 4 문제 데이터는 `stage15.js`의 중학생용 `s15`–`s34`입니다. 교사용 CD Level 3.xlsx의 Day 11–30을 1–20스테이지에 순서대로 배정하며, 각 30단어/30문제(총 600개)입니다. 1–10단계는 환각의 숲, 11–20단계는 안개의 숲과 버려진 성에 대응합니다. 원본의 영→한 시험지만 읽고 하단 한→영 시험지는 중복 수록하지 않습니다. 원본에 없는 품사는 `—`로 표시합니다. 명백한 오기 5건(entrance, inspect, complex, long for, weekly)을 수정했으며 각 맵의 `source.corrections`에 원본값을 보존합니다. `python3 scripts/import-world4-vocabulary.py '<원본 xlsx 경로>'`로 재생성할 수 있습니다. 월드 3의 8스테이지 클리어 후 월드 4가 열리고, 세로로 합친 한 장의 환각의 숲 지도에서 1–20단계가 위에서 아래로 순차 해금되며, 버려진 성은 맨 아래 20단계 옆에 배치합니다. 일반 Story 매칭 전투로 각 30문제(5쌍 × 6웨이브)를 플레이합니다. 기록은 `스토리 4장 <단계> · 환각의 숲과 버려진 성`으로 학습 레벨 간 공유합니다. 초등학생용은 `elementary-stages.js`의 `e15`–`e34`를 사용합니다. 다운로드의 교육부지정 초등영단어 800.pdf 전체 범위에서 연속 4항목마다 3개를 고정 시드(20261012)로 선정한 600개를 섞어 각 30단어씩 배정했습니다. 스테이지 안에는 동일한 한글 정답을 중복 배정하지 않습니다. PDF 셀 추출 원본은 `content/sources/elementary-800.json`, 선정된 원본 번호·페이지·해시·교정 내역은 각 맵의 `source`에 보존합니다. 명백한 철자·뜻 오류와 표 깨짐을 교정하며 원본에 없는 품사는 `—`로 표시합니다. `python3 scripts/import-world4-elementary-vocabulary.py content/sources/elementary-800.json --from-json`으로 재생성합니다. 초등·중학생 간 학습 레벨을 바꾸면 단어장만 바뀌며 스토리 기록과 해금 상태는 유지합니다. 웹·Android 번들에 지도와 문제 데이터를 함께 포함합니다.
- 제작 도구에서 각 맵의 학습 레벨을 선택합니다. 소유권과 공개/비공개 접근 정책에 더해 학생의 학습 레벨도 서버에서 확인합니다.
- 원격 DB migration: `20261007142709_account_learning_levels.sql` (연결된 Supabase MCP로 적용 및 검증 완료).

### 관리자 공지와 첨부 아이템

관리자 계정의 **프로필 → 콘텐츠 → 공지 보내기**에서 제목, 종류(공지/이벤트/기타), 내용과 수신 대상을 지정합니다. 전체 발송은 발송 시점의 가입 계정에 전달하며, 특정 유저는 아이디·이름으로 검색해 여러 명 선택할 수 있습니다. 크리스털·장비·스킨·펫·힐링포션·마나포션은 여러 종류를 첨부하고 종류별 1~999개를 지정할 수 있습니다.

로그인하면 미확인 공지를 오래된 순서로 표시합니다. 첨부 아이템은 작은 그림과 수량만 표시하며 **받기**를 누르면 선택한 본인 캐릭터에 한 번 지급합니다. 크리스털은 계정 공용 지갑에 지급하며 크리스털만 첨부된 공지는 캐릭터 없이도 받을 수 있습니다. 장비·포션을 받을 캐릭터가 없으면 먼저 생성한 뒤 받을 수 있습니다. 첨부 선물이 있으면 **받기**가 완료될 때까지 **닫기**가 비활성화됩니다. 수령 후 닫기를 누르면 공지가 닫히며, 선물이 없는 공지는 바로 닫을 수 있습니다. 확인 상태는 계정에 저장되어 다음 로그인에 다시 표시하지 않습니다. 네트워크 오류로 공지를 불러오지 못하면 프로필의 **공지 확인**에서 재시도합니다.

서버는 관리자 발송 권한, 수신자 접근, 캐릭터 소유권을 검사하고, 발송 요청 ID와 수신 기록 잠금으로 중복 발송·지급을 방지합니다. 운영 DB를 검증할 때는 별도의 트랜잭션에서 실행하고 테스트 계정·공지·아이템 변경을 모두 롤백해야 합니다.

### 명예의 전당 주간 보상

- 매주 일요일 밤 12시(한국시간 월요일 0시), 레벨·스토리·서바이벌 각 부문 캐릭터별 1~3위에 300/200/100 크리스털을 첨부한 축하 공지를 자동 발송합니다. 서바이벌 1위는 200개를 추가해 총 500개입니다. 여러 부문이나 캐릭터가 입상하면 각각 수령합니다.
- 레벨은 전체 누적 정답으로 산정하며, 스토리는 실제 클리어한 가장 높은 월드·스테이지 순입니다. 분기 월드의 같은 단계는 같은 진행도로 취급합니다. 실패·미완료 기록과 낮은 단계 재도전은 최종 클리어를 바꾸지 않습니다. 초등/중등 기록은 같은 진행도로 집계합니다. 동점은 누적 정답, 캐릭터 생성 시각, ID 순입니다.
- 서바이벌은 월요일 0시 이상~다음 월요일 0시 미만의 클리어만 집계합니다. 레벨·스토리도 마감 이후 기록은 해당 주 정산에서 제외합니다. 2026-10-26 주부터 적용하며 첫 발송은 2026-11-02 0시입니다.
- `wordoria-hall-of-fame-weekly-awards` Cron은 UTC 일요일 15시(`0 15 * * 0`)에 실행합니다. 부문·주·순위별 이력과 공지를 한 트랜잭션으로 저장하여 재실행해도 중복 발송하지 않습니다. 보상은 공지의 **받기**를 눌러 공용 지갑에 한 번 수령합니다.
- 장애 후 재시도는 운영 DB 관리자만 `select private.award_hall_of_fame_week(date 'YYYY-MM-DD');`로 해당 주 월요일을 지정해 실행합니다. 클라이언트에는 정산 함수·수상자 계정 ID·보상 이력 접근 권한이 없습니다.
- `scripts/verify-hall-of-fame.sql`은 운영 DB에서 명시적으로 실행하는 롤백 전용 검증입니다. 스테이지 순위·주간 경계·권한·보상 중복 수령을 확인하며 기본 `npm test`에서는 원격 DB를 호출하지 않습니다.
