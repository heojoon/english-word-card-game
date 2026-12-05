# World 12 release

배포 대상: https://heojoon.github.io/english-word-card-game/

승인된 초등·중등 24단계, 다섯 장면씩의 스토리, 일반전 A/B/C, 8·20 보너스, 12·24 보스를 통합했다. 보스와 일반 적 5종의 idle/attack/hit SD 및 위→아래 지도를 포함한다.

운영 프로젝트 uobagmggryhsqlpxhfob에 다음 마이그레이션을 적용하고 이력·함수·권한을 읽기 확인했다.

- 20261205234324_world_twelve
- 20261205234845_world_twelve_boss_slash

프런트는 원격 main 기반 독립 체크아웃에서 제작했다. 원래 체크아웃의 미완료 장비 변경은 포함하지 않는다. 신규 Edge Function이나 비밀값 변경은 없다.

검증: npm run build 성공, 변경 diff·소스 독립 검토, RGBA 스프라이트와 50px 간격 검토본·밝은/보라 배경·모바일 크기 시각 확인. 테스트 코드·브라우저 플레이테스트·운영 보상 청구 시뮬레이션은 사용자 지침에 따라 실행하지 않았다. 지도 버튼 좌표는 원화 실측 근사 좌표이며 브라우저 정렬 검사는 수행하지 않았다.

게시: 이 변경을 main에 push하면 GitHub Pages 및 Android build가 실행된다. 실제 배포 결과는 해당 커밋의 GitHub Actions에서 확인한다. Android 성공 시 wordoria-debug-apk가 생성된다.

복구: 프런트 커밋을 revert해 이전 화면으로 복귀할 수 있다. 이미 획득한 계정 점수·원장·크리스털은 삭제하지 않는다. 추가형 DB 변경을 되돌릴 필요가 있으면 별도 검토한 마이그레이션으로 처리한다.