# DB·데이터 계층 재설계

브랜치 `feature/db-redesign`. 지금은 화면 데이터 전체(`AppStateData`)를 JSON 한 덩어리로 Capacitor Preferences(`hs_lms_state`)에 저장한다. 이 구조에는 네 가지 문제가 있다.
- 작은 변경 하나에도 전체를 다시 쓴다.
- 동기화 결과와 사용자가 한 일(읽음 등)이 한 객체에 섞여 있어 동기화가 사용자 상태를 덮어쓸 수 있다.
- 계정을 바꿀 때 지우는 일을 코드가 직접 챙겨야 한다.
- 백그라운드 워커(Java)와 앱(TS)이 같은 기록을 따로 들고 있다.

이 문서는 이를 내장 SQLite 하나로 옮기는 최종 구조와 단계별 계획이다.

## 확정된 결정

| # | 결정 | 내용 |
| --- | --- | --- |
| D1 | `minSdkVersion` 22 → 26 | Android 8.0 이상. 0단계에서 반영 |
| D2 | 계정 격리 = 계정별 DB 파일 | `hs_app_<sessionTag>.db`, 로그아웃·게스트는 `hs_app_guest.db`. 1단계 |
| — | Gemini AI 완전 제외 | 외부 AI 호출·키·설정·UI를 없앤다(0단계에서 제거). DB에도 AI 요약용 `derived` 계층을 두지 않는다. 공지 3줄 요약·긴급 판정은 기기 안 규칙(`utils/noticeSummary.ts`, `isEmergencyNotice`)만 쓴다 |
| — | 비-K2Web 7개 출처 백그라운드 유지 여부 | 7단계에서 사용자가 결정. 그 전에는 `SchoolNoticeParser`·`SchoolNoticeChecker` 동작을 바꾸지 않는다 |
| — | 백업 차단 | `allowBackup="false"` + `dataExtractionRules`로 Android 12+ 클라우드 백업·기기 간 이전에서 모든 영역(root·file·database·sharedpref, device_* 포함)을 뺀다. DB에는 학적·성적이 들어가므로 다른 기기로 옮기지 않는다 |

## 1. 전체 구조

```
sources/**   학교 서버 요청 + 파싱 → 순수 객체 (DB를 모름)
   │
sync/**      sources 결과를 CacheTx 하나에 담아 한 번에 기록 (원격 캐시·장부만)
   │  CacheTx ─────────────┐
db/          LocalDb 브리지, 마이그레이션, repos/remoteCache, repos/userState, useLive
   │                       │
features/**  useLive로 읽기, 사용자 행동은 repos/userState로 쓰기 (sources 직접 import 금지)
```

### 1.1 LocalDb: 네이티브 플러그인, 메서드 3개

Java `LocalDbPlugin`(android.database.sqlite, 기기 내장 SQLite)은 SQL을 해석하지 않고 실행만 한다. 로직은 모두 TS 쪽에 둔다.

| 메서드 | 입력 | 출력 | 규칙 |
| --- | --- | --- | --- |
| `query` | `{ sql, params }` | `{ rows: object[] }` | 읽기 전용. `SELECT`·`WITH`·`PRAGMA` 읽기만 허용, 그 밖은 거부 |
| `batch` | `{ statements: { sql, params }[] }` | `{ changes: number, seq: number }` | 트랜잭션 하나로 실행해 모두 성공하거나 모두 취소. 쓰기는 이 메서드로만 |
| `changes` | `{ since: number }` | `{ seq: number, tables: string[] }` | `since` 이후 바뀐 테이블 이름. `batch`가 끝날 때 플러그인이 같은 내용으로 `localDbChange` 이벤트도 보낸다 |

- 열 DB 파일은 플러그인 내부 상태로 둔다(`open`은 따로 두지 않고 첫 `query`·`batch`의 `account` 인자로 고른다). 파일을 바꿀 때는 진행 중인 `batch`가 끝나야 바뀐다.
- 바뀐 테이블은 플러그인이 `batch`의 문장 앞부분(`INSERT INTO x`, `UPDATE x`, `DELETE FROM x`)에서 뽑는다. 뽑지 못한 문장이 있으면 `tables: ['*']`(전체 무효화)로 보낸다.
- 큰 숫자(ms 시각)는 Java에서 `long`으로 읽는다(`call.getData().optLong`, `.claude/rules/android.md`).
- 웹 개발 서버(`npm run dev`)와 Node 테스트에서는 같은 3메서드 인터페이스를 다른 엔진으로 구현한다. Node 테스트는 내장 `node:sqlite`, 브라우저 개발용은 1단계에서 정한다(후보: dev 전용 sql.js). 두 엔진 모두 최신 SQLite라서 기기에서 안 되는 문법도 실행된다. 그래서 아래 방언 검사기를 반드시 통과해야 한다.

### 1.2 마이그레이션: 한 줄짜리 순서

- `src/db/migrations/NNN_설명.sql` (`001_init.sql`, `002_…`). 번호는 빈칸 없이 늘리고, 한 번 배포한 파일은 고치지 않는다.
- `src/db/migrations/`를 단일 원본으로 두고, 빌드·동기화 시 Android assets(`public/db/migrations/`)에 포함한다(Java 쪽에 별도 SQL 사본을 손으로 두지 않는다).
- **Java `LocalDbHelper`가 DB를 열 때 assets의 마이그레이션 파일을 읽어 `PRAGMA user_version` 순서대로 직접 적용**하고, 같은 트랜잭션 안에서 `PRAGMA user_version = N`을 올린다. 따라서 앱 업데이트 후 화면을 열기 전에 백그라운드 워커가 먼저 깨어나도 스키마가 자동으로 최신화된다.
- Node 테스트와 웹 개발 환경에서는 같은 `src/db/migrations/*.sql` 파일을 실행한다.

### 1.3 계정별 DB 파일 (D2)

| 파일 | 언제 | 내용 |
| --- | --- | --- |
| `hs_app_<sessionTag>.db` | 로그인한 계정 | 그 계정의 원격 캐시·사용자 상태·장부 전부 |
| `hs_app_guest.db` | 로그아웃 상태, 로그인 전 학교 소식 보기 | 공개 정보(학교 공지·학사일정)만 |

- `sessionTag`는 `DebugLog.sessionTag`와 같은 규칙(학번 해시 앞 6자리)이라 파일 이름에 학번이 드러나지 않는다.
- DB 안 `meta` 테이블에 학번 전체 해시(`account_hash`)를 둔다. 열 때 값이 다르면(6자리가 겹친 경우) `hs_app_<sessionTag>_2.db`처럼 다음 이름을 쓴다.
- 계정 전환은 파일만 바꾼다. 이전 계정 데이터를 지우는 코드가 필요 없고, 다른 계정 데이터를 볼 수 없다.
- 로그아웃하면 그 계정 파일(`-wal`·`-shm` 포함)을 지운다. 지금 "로그아웃하면 저장한 비밀번호와 화면 데이터를 지워요" 안내와 같다. 게스트 파일은 남긴다.
- 로그인할 때 게스트 DB의 공개 데이터(학교 공지 읽음 기준 등)를 새 계정 DB로 옮기는 일은 `import` 한 번으로 한다. 지금 `App.tsx`가 `homepage`·`schoolReads`를 이어 받는 동작과 같다.

### 1.4 SQL 방언 규칙 (SQLite 3.8.x 기준)

기기마다 내장 SQLite 판이 다르다. 그래서 가장 보수적인 3.8.x 문법만 쓴다. `tests/check_sql_dialect.mjs`가 `src/db/**`의 `.sql`과 `.ts`(문자열 안 SQL)를 검사하고, `npm test`가 실패하게 한다.

| 금지 | 대신 |
| --- | --- |
| `ON CONFLICT … DO UPDATE/NOTHING` (UPSERT) | `INSERT OR IGNORE` 후 `UPDATE` (아래 패턴) |
| `INSERT OR REPLACE`, `REPLACE INTO` | 같음. REPLACE는 행을 지웠다 다시 넣어 rowid·트리거·외래키 동작이 바뀜 |
| `RETURNING` | 같은 `batch` 뒤에 `query`로 다시 읽기 |
| `STRICT` 테이블, `GENERATED ALWAYS` 열 | 앱 코드에서 타입 확인, 쓰는 시점에 계산해 일반 열에 저장 |
| `json_*()`, `->`, `->>` | JSON은 `TEXT`로 저장하고 TS에서 파싱 |
| 윈도 함수(`OVER (`, `WINDOW`), `FILTER (WHERE`, `NULLS FIRST/LAST`, `IIF()`, `format()` | 앱 코드에서 계산, `CASE WHEN`, `ORDER BY (x IS NULL), x`, `printf()` |
| `ALTER TABLE … RENAME COLUMN / DROP COLUMN` | 새 테이블을 만들어 옮기는 마이그레이션 |

검사기가 잡지 못하므로 리뷰에서 보는 것: `UPDATE … FROM`(3.33), 행 값 비교 `(a, b) = (?, ?)`(3.15), `TRUE`/`FALSE` 리터럴(3.23, 대신 1/0). 자리표시자는 `?`만 쓴다.

**upsert 패턴** (한 `batch` 안에서 두 문장):

```sql
INSERT OR IGNORE INTO rc_todo(item_id, course_id, kind, title, due_at, sync_gen) VALUES (?, ?, ?, ?, ?, ?);
UPDATE rc_todo SET course_id = ?, kind = ?, title = ?, due_at = ?, sync_gen = ? WHERE item_id = ?;
```

### 1.5 테이블 세 계층

이름 앞머리로 계층을 나눈다. 검사기와 `CacheTx`가 앞머리로 쓰기 권한을 판단한다.

**① 원격 캐시 `rc_*`**: 학교 서버가 준 것. 동기화가 통째로 덮어쓰고, 지워도 다시 받으면 복구된다.

| 테이블 | 키 | 지금 위치(AppStateData) |
| --- | --- | --- |
| `rc_course` | `course_id` | `courses` |
| `rc_todo` (과제·강의·퀴즈) | `item_id`(지금 ID 규칙 그대로, Java `TodoListParser`와 같음) | `assignments`·`lectures` |
| `rc_course_notice` | `notice_id` | `notices` |
| `rc_material` | `material_id` | `materials` |
| `rc_school_notice` | `(source_id, no)` | `homepage` 게시판 |
| `rc_event` (학사일정·신청 기간·비교과 통합, 물질화 열 포함) | `(src_kind, src_id)` | `homepage` 학사일정, `academicData.applicationPeriods`, 이룸 교내비교과 |
| `rc_academic` | `dataset`(시간표·성적·학적 등, 값은 JSON TEXT) | `academicData` |
| `rc_profile` | 한 줄 | `profile` |

모든 `rc_*`에는 `sync_gen INTEGER`(이 행을 마지막으로 쓴 동기화 번호)와 `fetched_at INTEGER`가 있다.

**② 사용자 영구 상태 `us_*`**: 사용자만 만든다. 동기화 코드는 쓸 수 없다(import 경계 + `CacheTx` 거부).

| 테이블 | 키 | 지금 위치 |
| --- | --- | --- |
| `us_read` | `(kind, item_key)` | `readNoticeIds`, `schoolReads` |
| `us_read_from` | `kind` | `schoolReadFrom` |
| `us_item_flag` (숨김·완료 표시 등) | `(kind, item_key, flag)` | 새 기능용 |
| `us_alert_override` | `(src_kind, src_id)` | `scheduleAlertOverrides` |
| `us_course_link` | `(system, external_id)` → `course_id` | 수동 과목 매칭 예외(자동 매칭은 저장하지 않고 selector에서 계산) |

원격 항목이 사라져도 `us_*` 행은 남는다. 화면은 조인으로만 합친다.

**③ 공용 장부·동기화 메타 `lg_*`, `sync_*`, `meta`**: 앱과 워커가 함께 보는 기록.

| 테이블 | 용도 | 지금 위치 |
| --- | --- | --- |
| `lg_seen` | 이미 본(알린) 항목 키. 중복 알림 방지 | `seenItemKeys`, `seenProgramIds`, `notifiedPeriodIds` |
| `lg_sent_reminder` | 보낸 마감 알림 | `sentReminders` |
| `lg_notification_log` | 발송 장부(`key PK`, `entity`, `channel`, `sent_at`, `by`). `INSERT OR IGNORE`에 성공한 쪽만 알림 발송 | JS·Java 중복 알림 원자적 차단 |
| `lg_school_baseline` | 출처별 읽음 기준 번호 | `homepage.readBaseline` |
| `sync_state` | 출처별 마지막 성공·실패 시각, 오류 코드 | `lastSyncAt` 등 |
| `meta` | `account_hash`, 만든 앱 버전 | — |

AI 요약 같은 `derived` 계층은 두지 않는다(Gemini 제외). 기기 안 3줄 요약은 `rc_course_notice.summary_lines`(TEXT) 열에 동기화가 함께 쓴다. 원격 본문에서 결정적으로 나오는 값이므로 원격 캐시에 속한다.

### 1.6 쓰기 시점 물질화와 로직 없는 `v_agenda`

마감 목록(오늘 화면, 일정, 위젯, 마감 알림)은 과제·강의·퀴즈(`rc_todo`)와 학사일정·신청 기간·비교과(`rc_event`)를 합쳐 만든다.

- **`rc_todo`는 별도 테이블로 복제하지 않는다.** `rc_todo` 자체의 `due_at`·`submitted`·`gone_at`을 그대로 원천으로 쓴다. 그래야 백그라운드 워커(Java)가 앱이 꺼진 상태에서 새 과제나 제출 완료를 감지해 `rc_todo`를 고쳤을 때 사본이 낡아지는 문제 없이 `v_agenda`에 즉시 반영된다.
- **일정 출처(`rc_event`)만 쓰기 시점에 물질화한다.** 한국어 제목 카테고리 분류(`categorizeSchedule`), 홈페이지↔HSCTIS 중복 제거 키(`dedup_key`), 자정 24:00 보정 `due_at`, 비교과 대상 여부(`eligible`), 카테고리 설정·오버라이드 반영 결과(`alert_on`)처럼 해석이 필요한 값은 TS `apply` 시점에 한 번 계산해 `rc_event` 열에 저장한다(알림 설정이 바뀌면 TS가 `rc_event.alert_on`만 일괄 갱신).
- **`v_agenda` 뷰는 로직 없는 `UNION ALL`이다.** 활성 `rc_todo`(미제출·`gone_at IS NULL`)와 물질화된 `rc_event` 대표 행을 합치고 `us_item_flag`·`us_alert_override`를 조인·필터링만 한다. `CASE`로 분류하거나 문자열 날짜를 해석하는 로직은 SQL에 넣지 않는다.
- 효과: 오늘·일정 화면, 알람(`DeadlineReminders`), 위젯(`DeadlineWidgetProvider`), 부팅 재예약(`BootReceiver`) 모두 `SELECT … FROM v_agenda WHERE due_at BETWEEN ? AND ? ORDER BY due_at` 하나로 최신 데이터를 읽는다(6단계).

### 1.7 CacheTx와 import 경계

```ts
await runSync('lms_todo', async tx => {          // tx: CacheTx
  const parsed = await sources.lms.fetchTodo();  // 순수 객체
  tx.replaceScope('rc_todo', { scope: 'all' }, parsed.items.map(toRow));
  tx.markSeen(parsed.items.map(i => i.id));      // lg_seen
});                                               // → LocalDb.batch 한 번
```

- `CacheTx`는 문장을 모았다가 마지막에 `batch` 한 번으로 보낸다. 중간에 실패하면 아무것도 쓰지 않는다.
- 쓸 수 있는 테이블은 `rc_*`, `lg_*`, `sync_*`뿐이다. `us_*`에 쓰는 문장이 들어오면 실행 전에 예외를 낸다.
- `replaceScope`는 표시하고 쓸어내는 방식이다. 새 `sync_gen`으로 upsert한 뒤 `DELETE FROM rc_x WHERE scope = ? AND sync_gen <> ?`. 일부 출처만 실패하면 그 출처의 scope는 건드리지 않아, 지금처럼 이전 목록이 남는다.
- 정적 경계(`tests/check_import_boundaries.mjs`, `npm test`):
  - `src/sync/**`, `src/sources/**` → `src/db/repos/userState` import 금지
  - `src/features/**` → `src/sources/**` 직접 import 금지
  - 기존 `src/services/**`·`src/components/**`는 옮기는 동안 규칙 대상이 아니다. 새 폴더로 옮긴 코드부터 적용된다.

### 1.8 `useLive`: 키 하나에 LRU 캐시 하나

```ts
const rows = useLive('agenda:week', 'SELECT * FROM v_agenda WHERE due_at BETWEEN ? AND ?', [from, to], ['rc_todo', 'rc_event', 'us_item_flag', 'us_alert_override']);
```

- 앱 전체에 캐시가 하나 있다. 키는 `key + JSON(params)`이고 최대 64개 LRU다. 같은 키를 쓰는 화면들은 결과를 공유하고, 화면을 다시 열면 캐시 값을 먼저 보여 준 뒤 새로 읽는다.
- `localDbChange` 이벤트(또는 앱 복귀 때 `changes({since})`)의 `tables`와 겹치는 항목만 다시 읽는다. `'*'`이면 모두 다시 읽는다.
- 읽기 결과가 이전과 같으면(얕은 비교) 리렌더하지 않는다.
- 쓰기 훅은 따로 두지 않는다. 사용자 행동은 `repos/userState` 함수가 `batch`로 쓰고, 변경 이벤트로 화면이 갱신된다.

## 2. 단계별 계획 (0~8)

각 단계는 따로 커밋·리뷰한다. "검증"은 그 단계를 끝냈다고 말하기 전에 실행할 것이다. 모든 단계에서 `npm run build`, `npm test`, `cd android && ./gradlew testDebugUnitTest`를 통과해야 한다.

| 단계 | 내용 | 검증 기준 |
| --- | --- | --- |
| **0** 안전망 | 이 문서, minSdk 26, `dataExtractionRules`, Gemini 제거(구 설정 하위 호환), 공용 fixture(`tests/fixtures/` LMS todo·K2Web 목록, TS·Java 같은 파일), SQL 방언 검사기, import 경계 검사기 | 세 명령 통과. 검사기 자기 검증(위반 샘플 실패·정상 샘플 통과). 구 `geminiApiKey`·`useGeminiSummary`·`sec_gemini_api_key`가 남은 설정을 불러와도 오류 없이 지워짐(Test 41) |
| **1** LocalDb 뼈대 | Java `LocalDbPlugin`(query/batch/changes) + `LocalDbHelper` assets 마이그레이션 러너, TS 브리지, Node(`node:sqlite`) 구현, `001_init.sql`(세 계층 빈 테이블), 계정별 파일 열기·전환·로그아웃 삭제 | Node 테스트: 마이그레이션 0→N, 재실행해도 변화 없음, `batch` 중간 실패 시 전부 취소, `changes` 테이블 목록. 에뮬레이터(API 26·36): 계정 A/B 전환 시 서로 데이터가 안 보임, 로그아웃 후 파일 없음, `adb backup`·기기 이전 대상 아님, Hot 프리페치 150ms 기준 실측 |
| **2** 원격 캐시 1차 (LMS) | `CacheTx`, `rc_course`·`rc_todo`·`rc_course_notice`·`rc_material`. 기존 `AppStateData` 저장은 유지하고 DB에 함께 쓴다(그림자 쓰기) | 같은 동기화 결과로 DB 행과 `AppStateData`가 같음(fixture 기반 비교 테스트). ID가 Java `TodoListParser`와 같음(fixture). 부분 실패 시 이전 행 유지 |
| **3** 사용자 상태 이전 | `us_read`·`us_read_from`·`us_alert_override`·`us_course_link`, 기존 `readNoticeIds`·`schoolReads`·`scheduleAlertOverrides` 1회 import(멱등), 읽음 표시를 DB에서 읽고 쓰기 | import 두 번 해도 같은 결과. 동기화 뒤에도 읽음 유지(동기화 코드가 `us_*`를 못 씀: 경계 검사 + CacheTx 거부 테스트) |
| **4** 일정 물질화 | `rc_event` 물질화(학교 일정·신청 기간·비교과) + 로직 없는 `v_agenda` 뷰(`rc_todo` + `rc_event`), 오늘·일정 화면을 `useLive`로 | 변환 함수 단위 테스트(마감 계산·카테고리 분류·중복 제거가 지금 `parseLectureDeadline`·`schedule.ts`·Java `parseDeadlineMs`와 같음). 화면 결과가 이전 구현과 같음(오프라인 미리보기) |
| **5** 학교·학사 데이터 | `rc_school_notice`·`rc_academic`·`rc_event`, 게스트 DB, 로그인 때 게스트 → 계정 import | K2Web fixture로 번호·제목·새 글 판단이 같음. 로그인 전 소식 보기 → 로그인 뒤 읽음 기준 유지 |
| **6** 공용 장부 | `lg_seen`·`lg_sent_reminder`·`lg_school_baseline`·`lg_notification_log`, Java 워커·알람·위젯이 같은 DB(`rc_todo`·`v_agenda`·장부)를 직접 읽고 씀(WAL), `syncNativeReminders` 제거 | 앱과 워커가 `lg_notification_log`(`INSERT OR IGNORE`)로 같은 항목을 두 번 알리지 않음(에뮬레이터: 앱 종료 → 워커 실행 → 앱 실행). 구버전 DB에서 화면을 열기 전에 워커가 먼저 실행돼도 `LocalDbHelper`가 스키마를 올려 정상 동작 |
| **7** 백그라운드 학교 새 글 | 사용자 결정(비-K2Web 7개 출처를 백그라운드에서 계속 확인할지)에 따라 `SchoolNoticeChecker`를 DB 장부로 옮기거나 범위 조정 | fixture로 TS/Java 일치. 결정한 출처만 워커가 요청함 |
| **8** 정리 | `hs_lms_state` 덩어리 저장 제거(1회 이전 뒤 삭제), 쓰지 않는 코드·필드 삭제, 크기·속도 측정, 릴리스 | 이전 버전 설치본 위에 업데이트 설치 → 읽음·알림 기록 유지, 중복 알림 없음. 시작 시간·DB 크기 기록 |

## 3. 0단계에서 만든 것

- `android/variables.gradle`: `minSdkVersion = 26`
- `android/app/src/main/res/xml/data_extraction_rules.xml`, `AndroidManifest.xml`의 `android:dataExtractionRules`
- Gemini 제거: `src/services/gemini.ts` 삭제. 기기 안 요약은 `src/utils/noticeSummary.ts`로 분리(지금 동작 그대로). 설정 타입·저장소·배포 정책·로그인·설정·앱 정보 화면에서 키와 토글 삭제. `loadConfig`는 예전 필드를 버리고 다시 저장하며, 보안 저장소의 `sec_gemini_api_key`를 지운다
- `tests/fixtures/` (README 참고), `tests/test_fixtures.mjs`, `android/app/src/test/java/kr/ac/hs/lmsnotifier/FixtureParityTest.java`(테스트 전용 `org.json:json` 추가)
- `tests/check_sql_dialect.mjs`, `tests/check_import_boundaries.mjs`, 자기 검증 `tests/test_safety_checks.mjs`
- `npm test` = 기존 Test 1~62 + fixture + 검사기 자기 검증 + 두 검사기 실행 (네트워크 접속 없음)

minSdk 26이 되어 `Build.VERSION_CODES.M`·`O` 분기 일부가 항상 참이 되지만, 0단계에서는 동작을 바꾸지 않으려고 그대로 두었다(8단계 정리 대상).
