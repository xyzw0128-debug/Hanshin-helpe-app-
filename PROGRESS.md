# 화면 구성 개편 진행 상황

브랜치 `feature/ia-redesign` (main에서 분기, 아직 push 안 함). 설계는 [docs/ia-redesign.md](docs/ia-redesign.md), 작업 순서는 8.3.
배포 대상은 공용(general) 앱. 개인용 브랜치(`feature/personal-variant`)는 건드리지 않는다.

## 끝낸 것
- 설계 문서와 결정 6개 (e6cfada)
- 1단계: 하단 5탭, 전체메뉴 삭제, 자료실 화면 제거, 알림 target 새 이름과 옛 이름 변환 (a0c4a50)
  - 임시 처리: `news:school` → 홈, `news:schedule`·`academics:schedule` → 학사 탭 (4단계에서 실제 화면으로)

## 다음
2. 할 일 `전체` 목록, 소식 > 과목 공지, 수업 > 과목 상세
3. 학사 허브 + 기존 성적·졸업 화면 이동, 가리기 통합
4. 새 데이터 연결: 소식 > 학교 공지·일정, 학사 하위 화면, 채플
5. 알림: 학교 게시판·일정·신청 기간 target, 묶음 알림, 게시판 알림을 게시판별 설정·기본 꺼짐으로
6. 런처 바로가기, 로그인 전 소식 보기, 통합 검색 확장
7. 홈 카드 구성 정리와 저장값 이전 (졸업 학점 카드 제거 — 결정 4)

## 단계마다 할 일
1. 구현
2. 검증: `npm run build`, `npm test`, Java를 바꿨으면 `npx cap sync android` 후
   `cd android && JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 ./gradlew testDebugUnitTest --rerun`
   (워크트리에서 cap sync가 바꾼 `android/capacitor.settings.gradle`은 `git checkout --`으로 되돌림)
3. 화면 확인: 프록시 없는 `npx vite preview --port 4174`로 dist를 띄우고 localStorage에 가짜 데이터를 넣어 확인
   (`CapacitorStorage.hs_lms_config`, `CapacitorStorage.hs_lms_state`, `capacitor-storage_sec_user_pw`). 끝나면 localStorage 비우기
4. **코드 리뷰는 Gemini Neon에게 맡긴다** (사용자 지시). 읽기 전용 plan 모드로:
   `agy --model gemini-4-neon-high --mode plan --sandbox -p "<리뷰 요청: git diff <이전 커밋>..HEAD 를 보고 버그·누락 지적>"`
   (`-p`는 맨 끝). 지적 중 맞는 것만 고치고, 무엇을 받아들이고 버렸는지 사용자에게 알림
5. 단계별로 따로 커밋, 이 파일 갱신

## 사용자에게 먼저 물을 것
- 실제 학교 서버에 접속하는 확인(실계정 로그인은 PC 세션을 끊음)
- 설계에 없는 선택. 예: 결정 3(신청형만 기본 켬)과 "신청 기간 알림은 학생이 카테고리를 골라 받기" 방향을 어떻게 합칠지

## 결정 (docs/ia-redesign.md 10절 요약)
1. 홈 마감 임박에는 알림 켜 둔 학교 일정만 섞음
2. 자료실은 개편에서 뺌 (다운로드 지원 전까지)
3. 학교 일정·신청 기간 알림은 신청형만 기본 켬
4. 졸업 학점 홈 카드 뺌
5. 학교 게시판 알림은 기본 꺼짐 (게시판별 설정)
6. 런처 바로가기·로그인 전 소식은 넣되 마지막 단계(6)
