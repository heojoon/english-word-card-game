# World Eleven Boss Skills Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** 승인된 두 보스의 고유 기술 4개와 SD 동작/효과를 실제 전투에 연결한다.
**Architecture:** world-eleven-boss.js가 결정적 기술 상태·경계·피해를 소유한다. crystal-game.js는 기존 SD의 기술별 프레임·변환과 상태 표시를 렌더링하고 CSS가 장식 효과를 담당한다.
**Tech Stack:** Vanilla JS, CSS, Node test runner.
**Spec:** docs/superpowers/specs/2026-11-29-world-eleven-boss-skills-design.md

## Global Constraints
- 기존 미커밋 story-novel.js/world-eleven-content.js 보존. 현재 작업 공간에서 직접 구현하며 커밋·배포하지 않는다.
- 보스별 2개, 15초/6초/70%, 12초 재배열, HP 80/60/40/20%, 3초 3정답, 2.5초 예고 2연타, 3초 취약 +50%.
- 아이스 타임으로 기술 전체 정지, 공용 피해 방어 경로 유지, 브라우저 검사 미실행.

## Review Focus
- 큰 delta와 동일 시점의 정답/기술 접촉: 중복/누락 없이 순서 유지.
- 다중 임계치와 처치: 죽은 보스의 큐/지연 피해 폐기.
- 5쌍 보드 전환 중 갈고리 저지와 재배열: 실제 정답 수와 pair ID 보존.
- 마나 실드·펫 보호·모션 감소·시간 정지: 방어/대응 시간/정지 보존.
- 렌더링 재시작: 모델의 시간으로 SD 자세와 효과를 구동, 기술 안내와 접촉 일치.

### Task 1: Deterministic boss skills
**Files:** world-eleven-boss.js; scripts/verify-world-eleven-boss-skills.mjs; scripts/verify-world-eleven.mjs; package.json.
**Interfaces:** reset/advance/pick/damage/visual 유지. skillVisual(s)는 notice, effect, progress, sprite motion을 반환한다.
- [x] 실패 회귀 작성: 주기 경계, 감쇄/증폭, 3정답 저지/실패 접촉, 2연타, 방어, 큐, 정지/재사용, 종료, 재배열 정답 보존.
- [x] 새 검사 실행 후 미구현으로 실패 확인.
- [x] 독립 기술 시간·임계치 큐·공용 피해 구현, 기존 기본 DMG 검사를 기술 없는 조건으로 한정.
- [x] 관련 검사 통과 확인.

### Task 2: SD feedback and integration
**Files:** crystal-game.js; crystal-game.css; assets/monsters/world-11/skill-animation-contract.json; GAME_DESIGN.md.
**Interfaces:** Task 1의 skillVisual, visual, advance 이벤트를 소비한다.
- [x] 기술별 렌더링을 실제 VM 함수 호출로 검증하는 회귀 추가.
- [x] 기술 안내·진행률·실제 접촉 효과·기존 SD 프레임 변환 통합. 기존 보스 소개에 효과 설명 추가.
- [x] npm test 및 npm run build 실행, 결과 확인.
- [x] 최종 변경 검토 및 검수 미실행 범위 보고.

## Verification and review
- npm test: 282 passed, 0 failed. npm run build: exit 0, dist prepared. git diff --check: passed.
- Fresh code review identified boundary multipliers, frozen Hook interruption, final-board reorder consumption and overlapping reorder feedback. All four fixed with regression coverage.
- Browser checks not requested and not run. Existing generated SD bitmap assets preserved. No commit or deployment.
