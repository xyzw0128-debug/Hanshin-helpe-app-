# 화면 구성 개편 진행 상황

브랜치 `feature/ia-redesign` (main에서 분기, 아직 push 안 함). 설계는 [docs/ia-redesign.md](docs/ia-redesign.md), 작업 순서는 8.3.
배포 대상은 공용(general) 앱. 개인용 브랜치(`feature/personal-variant`)는 건드리지 않는다.

## 끝낸 것
- 설계 문서와 결정 6개 (e6cfada)
- 1단계: 하단 5탭, 전체메뉴 삭제, 자료실 화면 제거, 알림 target 새 이름과 옛 이름 변환 (a0c4a50)
  - 임시 처리: `news:school` → 홈, `news:schedule`·`academics:schedule` → 학사 허브 (4단계에서 실제 화면으로)
  - Neon 리뷰 반영은 2단계 커밋에 함께 (06d0805)
- 2단계: 할 일 `[전체|과제·퀴즈|강의]`·상태 거르기, 과목 공지 안 읽음 거르기, 수업 `[시간표|과목]`·과목 상세 (06d0805, 리뷰 반영 7da6c9b)
  - 뒤로가기: 탭 안 위 화면(과목 상세→목록, 학사 하위→허브) → 이전 화면 → 홈. 다른 탭이 기억하는 화면은 유지
- 3단계: 학사 허브(점검 요약 + 목록), 성적·졸업 진단 하위 화면, 가리기를 학사 탭 전체로 (4b2e7d2, 리뷰 반영 b773f80)
  - 리뷰에서 찾은 기존 버그도 고침: `gradeChecks.ts`가 학기를 오래된 순으로 가정했는데 저장은 최신 순이라 재수강·학사경고가 거꾸로 셈

### 설계와 다르게 했거나 미룬 것
- 학사 하위 화면(성적·졸업 진단)의 가리기는 값마다 •••가 아니라 화면 전체를 "가려져 있습니다" 카드로 막음. 허브의 요약값만 ••• + 길게 눌러 보기
- 가리기 중에는 점검 요약에서 학사경고·재수강 줄을 아예 뺌(줄이 있다는 것 자체가 민감)
- 학사 상단 기준 시각은 `lastUpdated` 문자열 그대로(상대 시각 "N시간 전" 아님: 저장값이 시각 숫자가 아님)
- 강의 상세 시트 없음(강의 카드에 기간·진도·캘린더가 이미 있음). `todo:lectures` 알림은 강의 목록까지만
- 시간표 블록 → 과목 상세 연결 없음(시간표 과목명과 LMS 과목을 잇는 기준이 없음)
- 탭을 오갈 때 목록 스크롤·과목 거르기는 유지하지 않음(탭에 돌아오면 맨 위, 거르기 처음으로)

## 다음
4. 새 데이터 연결: 소식 > 학교 공지·일정, 학사 하위 화면, 채플
5. 알림: 학교 게시판·일정·신청 기간 target, 묶음 알림, 게시판 알림을 게시판별 설정·기본 꺼짐으로
6. 런처 바로가기, 로그인 전 소식 보기, 통합 검색 확장
7. 홈 카드 구성 정리와 저장값 이전 (졸업 학점 카드 제거 — 결정 4)

## 단계마다 할 일
1. 구현
2. 검증: `npm run build`, `npm test`, Java를 바꿨으면 `npx cap sync android` 후
   `cd android && JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 ./gradlew testDebugUnitTest --rerun`
   (워크트리에서 cap sync가 바꾼 `android/capacitor.settings.gradle`은 `git checkout --`으로 되돌림)
3. 화면 확인: 프록시 없는 `npx vite preview --port 4174`로 dist를 띄우고 (미리보기 도구의 launch.json은 원래 체크아웃 것이라
   워크트리 dist를 못 띄움 → 셸에서 띄우고 `preview_start {url}`. 안드로이드 뒤로가기는 `window.dispatchEvent(new Event('hsBackButton'))`) localStorage에 가짜 데이터를 넣어 확인
   (`CapacitorStorage.hs_lms_config`, `CapacitorStorage.hs_lms_state`, `capacitor-storage_sec_user_pw`). 끝나면 localStorage 비우기
4. **코드 리뷰는 Gemini Neon에게 맡긴다** (사용자 지시). 읽기 전용 plan 모드로:
   `agy --model gemini-4-neon-high --mode plan --sandbox -p "<리뷰 요청 + diff 본문>"` (`-p`는 맨 끝).
   헤드리스 plan 모드는 셸 명령(git) 권한이 없어 빈 답이 나오므로 **diff를 프롬프트에 직접 넣는다**.
   커밋 뒤 백그라운드로 돌리고 다음 단계를 진행, 지적은 코드로 확인해 맞는 것만 "N단계 리뷰 반영" 커밋으로. 지적 중 맞는 것만 고치고, 무엇을 받아들이고 버렸는지 사용자에게 알림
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
