---
paths:
  - "android/**"
  - "src/services/backgroundSync.ts"
  - "src/services/appShell.ts"
  - "src/services/lmsScraper.ts"
  - "package.json"
---

# Android / Java 네이티브 규칙

- `android/app/src/main/java/kr/ac/hs/lmsnotifier/` — 네이티브 플러그인
  - `BackgroundSyncWorker.java` — WorkManager 백그라운드 동기화. `doTodoList.dunet` 파싱은 **`TodoListParser.java`에 Java로 따로 구현**. 진행 중 목록(`proceedable`)으로 새 과제·강의, 완료 목록(`complete`)으로 새 과목 공지와 제출 완료를 확인
  - `DeadlineReminders.java` — 마감 하루 전·3시간 전 알림(AlarmManager). 앱이 목록 전체를 넘기고 워커가 이어서 고침. `BootReceiver`가 재부팅 뒤 다시 예약, `DeadlineWidgetProvider`(홈 화면 위젯)가 같은 목록을 보여 줌
  - `MainActivity.java`, `AppShellPlugin.java` — 뒤로가기(웹 화면이 알려 준 상태로 판단), 알림을 눌러 연 화면 전달
  - `NativeAppLauncherPlugin.java` — 다른 캠퍼스 앱 실행
- **TS/Java 이중 구현**: LMS todo 목록 파싱(`lmsScraper.ts`의 `getTodoList`)을 바꾸면 `TodoListParser.java`(백그라운드 워커용)도 같이 맞춰야 함. 항목 ID가 다르면 중복 알림이 가므로 `npm test`의 Test 38이 두 파서의 ID·마감 시각 일치를 HAR로 검증함(JDK 필요). 마감 알림 목록 병합(`DeadlineReminders.merge`)은 `cd android && ./gradlew testDebugUnitTest`로 검증. 플러그인 메서드를 추가하거나 바꾸면 `@PluginMethod`와 `registerPlugin` 인터페이스를 함께 수정. 밀리초 시각 같은 큰 숫자는 JSON에서 Long으로 와서 `call.getDouble`/`getInt`로 읽히지 않으므로 `call.getData().optLong(...)`을 쓸 것.
- **네이티브에서 `HttpURLConnection`에 Cookie 헤더를 직접 넣지 말 것**(앱 프로세스가 떠 있을 때): Capacitor가 전역 `CookieHandler`를 등록해 두어 CookieManager 쿠키가 자동으로 한 줄 더 붙고, 두 줄이 되면 LMS가 모든 요청을 "잘못된 경로입니다"(HTTP 500)로 거부함. 워커는 핸들러가 없을 때(앱이 꺼진 프로세스)만 직접 넣음.
- **버전 동기화**: 버전을 올릴 때는 `package.json`의 `version`과 `android/app/build.gradle`의 `versionCode`/`versionName`을 함께 수정.
