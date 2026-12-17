// DB 재설계 2단계 테스트: CacheTx·runSync, LMS 원격 캐시(rc_course·rc_todo·rc_course_notice(_body)·rc_material) 그림자 쓰기.
// Node 내장 node:sqlite(nodeDriver)로 임시 폴더에서 돌리고 끝나면 지운다. 네트워크 접속 없음.
// 실행: npx tsx tests/test_remote_cache.mjs
import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { createNodeLocalDb } from '../src/db/nodeDriver.ts';
import { accountScopeFor, GUEST_SCOPE } from '../src/db/types.ts';
import { CacheTx, runSync, recordSyncFailure } from '../src/db/cacheTx.ts';
import { readLmsSnapshot, LMS_SOURCES, writeCourses } from '../src/db/repos/remoteCache.ts';
import { shadowWriteLmsSync, shadowWriteNoticeDetails, shadowDeleteAccountOnLogout } from '../src/sync/lmsShadow.ts';
import { LmsScraperService } from '../src/services/lmsScraper.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS = path.join(ROOT, 'src/db/migrations');
const FIXTURES = path.join(ROOT, 'tests/fixtures/lms_todo');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}`);
    throw e;
  }
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-remotecache-'));
let dirCount = 0;
const openDb = () => createNodeLocalDb({ dir: path.join(tmpRoot, `d${++dirCount}`), migrationsDir: MIGRATIONS });
const opened = [];
const freshDb = () => {
  const db = openDb();
  opened.push(db);
  return db;
};

/** ms → 기기 현지 'YYYY-MM-DDTHH:mm:ss' (tests/test_fixtures.mjs와 같은 형식) */
function localStamp(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const USER = 'tester01';
const OTHER = 'tester02';
let clock = 1_900_000_000_000;
const now = () => clock;

// ---- 가짜 LMS 항목 ----
const course = (id, nm) => ({ course_id: id, class_no: '01', course_nm: nm, prof_nm: '교수' });
const assignment = (id, title, deadline, submitted = false) => ({
  id, courseId: 'C1', courseNm: '과목1', title, deadlineStr: deadline || '', deadlineDate: deadline, statusInfo: submitted ? '제출완료' : '미제출',
  isSubmitted: submitted, ddayBadgeText: 'D-1', badgeType: 'normal', timeLeftText: '', scoreText: '배점 미공개', description: '',
});
const lecture = (id, title, periodStr, pct = 0) => ({
  id, courseId: 'C1', courseNm: '과목1', title, periodStr, statusInfo: '미수강', isAttended: pct >= 100, timeStr: `${pct}%`, progressPercent: pct,
});
const notice = (id, title, extra = {}) => ({
  id, courseId: 'C1', courseNm: '과목1', boardNo: '7', boardItemNo: id, title, author: '', dateStr: '2099.03.02',
  isUrgent: false, summaryLines: [title], fullBody: title, attachments: [], ...extra,
});
const material = (id, title) => ({ id, courseId: 'C1', courseNm: '과목1', title, dateStr: '(종료시한 : 2099.08.22 17:00:00)' });

function input(over = {}) {
  return {
    courses: [course('C1', '과목1'), course('C2', '과목2')],
    coursesOk: true,
    portalNotices: [notice('P1', '포털 공지', { courseId: 'PORTAL_LMS', boardNo: '14' })],
    portalOk: true,
    assignments: [assignment('C1_assignment_A', '과제 A', '2099-04-20T14:59:00.000Z'), assignment('C1_quiz_Q', '[퀴즈] 퀴즈', '2099-05-01T09:30:15.000Z')],
    lectures: [lecture('C1_lecture_L', '1주차 강의', '2099.03.01 00:00:00 ~ 2099.03.22 23:59:00')],
    todoNotices: [notice('N1', '과목 공지')],
    materials: [material('C1_material_M', '자료')],
    todoOk: true,
    ...over,
  };
}

const count = async (db, account, table, where = '1 = 1', params = []) =>
  Number((await db.query(account, `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, params))[0].n);
const syncState = async (db, account, source) => (await db.query(account, 'SELECT * FROM sync_state WHERE source = ?', [source]))[0];

try {
  console.log('원격 캐시(2단계) 테스트');
  const ACC = await accountScopeFor(USER);
  const ACC2 = await accountScopeFor(OTHER);

  // ---- 1. CacheTx·runSync ----
  await test('CacheTx: us_*·meta·모르는 문장·SELECT·DDL은 실행 전에 거부', () => {
    const tx = new CacheTx('t', 1, 0);
    assert.throws(() => tx.exec('INSERT INTO us_read (kind, item_key) VALUES (?, ?)', ['a', 'b']), /rc_·lg_·sync_/);
    assert.throws(() => tx.exec('UPDATE us_item_flag SET set_at = 1'), /rc_·lg_·sync_/);
    assert.throws(() => tx.exec('DELETE FROM meta'), /rc_·lg_·sync_/);
    assert.throws(() => tx.exec('DELETE rc_todo'), /rc_·lg_·sync_/); // 바뀐 테이블을 알 수 없음 → '*'
    assert.throws(() => tx.exec('SELECT 1'), /CacheTx/);
    assert.throws(() => tx.exec('CREATE TABLE rc_x (a)'), /INSERT·UPDATE·DELETE/);
    assert.throws(() => tx.exec('DELETE FROM rc_todo; DELETE FROM us_read'), /문장 하나/);
    assert.throws(() => tx.exec('UPDATE rc_todo SET due_at = ?', [NaN]), /숫자가 아닌/);
    assert.throws(() => tx.upsert('us_read', ['kind', 'item_key'], { kind: 'a', item_key: 'b' }), /rc_·lg_·sync_/);
    assert.throws(() => tx.upsert('rc_todo; DROP TABLE x', ['item_id'], { item_id: 'a' }), /이름/);
    assert.throws(() => tx.upsert('rc_todo', ['item_id'], { kind: 'x' }), /키 열/);
    assert.strictEqual(tx.size, 0, '거부된 문장은 모이지 않음');
    tx.upsert('rc_course', ['course_id'], { course_id: 'C' });
    assert.strictEqual(tx.size, 1, '키 밖 열이 없으면 INSERT OR IGNORE만');
    tx.markSeen('todo', ['a', 'b']);
    assert.strictEqual(tx.size, 5);
  });

  await test('runSync: us_* 쓰기 시도는 아무것도 기록하지 않고 실패만 남김', async () => {
    const db = freshDb();
    await assert.rejects(
      runSync(db, ACC, 'lms_courses', tx => {
        writeCourses(tx, [course('C1', '과목1')]);
        tx.exec('INSERT INTO us_read (kind, item_key) VALUES (?, ?)', ['notice', 'x']);
      }, { now }),
      /rc_·lg_·sync_/
    );
    assert.strictEqual(await count(db, ACC, 'rc_course'), 0);
    assert.strictEqual(await count(db, ACC, 'us_read'), 0);
    const st = await syncState(db, ACC, 'lms_courses');
    assert.strictEqual(st.sync_gen, 0);
    assert.strictEqual(st.last_fail_at, clock);
    assert.strictEqual(st.error_code, 'Error');
  });

  await test('runSync: batch 중간 SQL 오류면 rc_*·sync_gen 모두 그대로 (전체 롤백)', async () => {
    const db = freshDb();
    await runSync(db, ACC, 'lms_courses', tx => writeCourses(tx, [course('C1', '과목1')]), { now });
    clock += 1000;
    await assert.rejects(
      runSync(db, ACC, 'lms_courses', tx => {
        writeCourses(tx, [course('C2', '과목2'), course('C3', '과목3')]);
        tx.exec('INSERT INTO rc_course (course_id) VALUES (NULL)'); // NOT NULL 위반
      }, { now })
    );
    assert.deepStrictEqual((await db.query(ACC, 'SELECT course_id, sync_gen FROM rc_course')).map(r => [r.course_id, r.sync_gen]), [['C1', 1]]);
    const st = await syncState(db, ACC, 'lms_courses');
    assert.strictEqual(st.sync_gen, 1);
    assert.strictEqual(st.last_ok_at, clock - 1000);
    assert.strictEqual(st.last_fail_at, clock);
    assert.ok(st.error_code);
  });

  await test('runSync: 같은 (계정, 출처) 동시 호출은 줄 세워 sync_gen이 겹치지 않음', async () => {
    const db = freshDb();
    const seen = [];
    const jobs = Array.from({ length: 6 }, (_, i) =>
      runSync(db, ACC, 'lms_todo', async tx => {
        await new Promise(r => setTimeout(r, (6 - i) * 3));
        seen.push(tx.gen);
        tx.upsert('rc_course', ['course_id'], { course_id: `G${tx.gen}`, scope: 'gen_test', sync_gen: tx.gen });
      })
    );
    // 다른 출처는 따로 진행
    const other = runSync(db, ACC, 'lms_courses', tx => writeCourses(tx, [course('C1', 'x')]));
    await Promise.all([...jobs, other]);
    assert.deepStrictEqual(seen, [1, 2, 3, 4, 5, 6]);
    assert.strictEqual((await syncState(db, ACC, 'lms_todo')).sync_gen, 6);
    assert.strictEqual((await syncState(db, ACC, 'lms_courses')).sync_gen, 1);
    assert.strictEqual(await count(db, ACC, 'rc_course', 'scope = ?', ['gen_test']), 6);
    // 앞 작업이 실패해도 뒤 작업은 실행
    const failed = runSync(db, ACC, 'lms_todo', () => {
      throw new Error('boom');
    });
    const after = runSync(db, ACC, 'lms_todo', tx => tx.gen);
    await assert.rejects(failed, /boom/);
    assert.strictEqual(await after, 7);
  });

  await test('recordSyncFailure: 실패 기록만 남기고 sync_gen·last_ok_at 유지', async () => {
    const db = freshDb();
    await runSync(db, ACC, 'x_src', () => undefined, { now });
    clock += 5;
    await recordSyncFailure(db, ACC, 'x_src', { code: 'E_NET', message: '학번 20991234 포함' }, clock);
    const st = await syncState(db, ACC, 'x_src');
    assert.strictEqual(st.sync_gen, 1);
    assert.strictEqual(st.last_ok_at, clock - 5);
    assert.strictEqual(st.error_code, 'E_NET', '메시지는 기록하지 않음');
  });

  // ---- 2. fixture 패리티 ----
  await test('fixture: rc_todo item_id·kind·due_at이 expected.json(Java TodoListParser)·AppStateData와 같고 v_agenda에 보임', async () => {
    const files = fs.readdirSync(FIXTURES).filter(f => f.endsWith('.html'));
    assert.ok(files.length > 0);
    for (const f of files) {
      const db = freshDb();
      const expected = JSON.parse(fs.readFileSync(path.join(FIXTURES, f.replace(/\.html$/, '.expected.json')), 'utf8'));
      const r = LmsScraperService.parseTodoListHtml(fs.readFileSync(path.join(FIXTURES, f), 'utf8'));
      // useLmsSync와 같게: 과제 + 퀴즈를 assignments로
      const assignments = [...r.assignments, ...r.quizzes];
      const res = await shadowWriteLmsSync(USER, input({ courses: [], portalNotices: [], assignments, lectures: r.lectures, todoNotices: r.notices, materials: r.materials || [] }), { db, now });
      assert.deepStrictEqual(res.written.sort(), ['lms_courses', 'lms_portal_notices', 'lms_todo']);

      const todo = await db.query(ACC, 'SELECT item_id, kind, due_at, submitted FROM rc_todo');
      const boards = await db.query(ACC, 'SELECT notice_id FROM rc_course_notice');
      const rows = [
        ...todo.map(t => ({ id: t.item_id, kind: t.kind, deadline: localStamp(t.due_at) })),
        ...boards.map(b => ({ id: b.notice_id, kind: 'board', deadline: null })),
      ].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      assert.deepStrictEqual(rows, expected.items, `${f}: DB 행이 expected.json과 다름`);

      const agenda = await db.query(ACC, "SELECT src_id, sub_kind, due_at FROM v_agenda WHERE entry_kind = 'todo' ORDER BY src_id");
      const wantAgenda = todo.filter(t => t.due_at !== null && t.submitted === 0).map(t => t.item_id).sort();
      assert.deepStrictEqual(agenda.map(a => a.src_id), wantAgenda);
      assert.ok(agenda.length > 0);
      assert.ok(!agenda.some(a => a.src_id.includes('과제 제출…/끝')), '마감 없는 항목은 v_agenda에 없음');

      // AppStateData와 같은 내용으로 되살아남
      const snap = await readLmsSnapshot(db, ACC);
      const byId = list => JSON.parse(JSON.stringify(list)).sort((a, b) => (a.id < b.id ? -1 : 1));
      assert.deepStrictEqual(byId(snap.assignments), byId(assignments));
      assert.deepStrictEqual(byId(snap.lectures), byId(r.lectures));
      assert.deepStrictEqual(byId(snap.notices), byId(r.notices));
      assert.deepStrictEqual(byId(snap.materials), byId(r.materials || []));
    }
  });

  // ---- 3. 툼스톤 ----
  await test('사라진 할 일은 gone_at 표시(첫 시각 유지), 다시 나오면 복구', async () => {
    const db = freshDb();
    const base = input();
    await shadowWriteLmsSync(USER, base, { db, now });
    const t1 = (clock += 60_000);
    await shadowWriteLmsSync(USER, input({ assignments: [base.assignments[0]] }), { db, now });
    const gone = async () => (await db.query(ACC, 'SELECT gone_at FROM rc_todo WHERE item_id = ?', ['C1_quiz_Q']))[0].gone_at;
    assert.strictEqual(await gone(), t1);
    clock += 60_000;
    await shadowWriteLmsSync(USER, input({ assignments: [base.assignments[0]] }), { db, now });
    assert.strictEqual(await gone(), t1, '이미 사라진 항목은 처음 시각 유지');
    assert.strictEqual(await count(db, ACC, 'v_agenda', 'src_id = ?', ['C1_quiz_Q']), 0);
    assert.ok(!(await readLmsSnapshot(db, ACC)).assignments.some(a => a.id === 'C1_quiz_Q'));
    clock += 60_000;
    await shadowWriteLmsSync(USER, base, { db, now });
    assert.strictEqual(await gone(), null);
    assert.strictEqual(await count(db, ACC, 'v_agenda', 'src_id = ?', ['C1_quiz_Q']), 1);
    // 오래된 표시는 지움
    await shadowWriteLmsSync(USER, input({ assignments: [] }), { db, now });
    clock += 31 * 24 * 3600 * 1000;
    await shadowWriteLmsSync(USER, input({ assignments: [] }), { db, now });
    assert.strictEqual(await count(db, ACC, 'rc_todo', "kind <> 'lecture'"), 0);
  });

  // ---- 4. 부분 실패 ----
  await test('부분 실패: 실패한 출처의 이전 행은 그대로, sync_state에만 실패 기록, 성공한 출처는 갱신', async () => {
    const db = freshDb();
    await shadowWriteLmsSync(USER, input(), { db, now });
    const before = {
      todo: await count(db, ACC, 'rc_todo'),
      notices: await count(db, ACC, 'rc_course_notice'),
      materials: await count(db, ACC, 'rc_material'),
    };
    clock += 1000;
    const res = await shadowWriteLmsSync(
      USER,
      input({ courses: [course('C1', '과목1 새 이름')], todoOk: false, assignments: [], lectures: [], todoNotices: [], materials: [], portalOk: false, portalNotices: [] }),
      { db, now }
    );
    assert.deepStrictEqual(res.written, ['lms_courses']);
    assert.deepStrictEqual(res.failed.sort(), ['lms_portal_notices', 'lms_todo']);
    assert.strictEqual(await count(db, ACC, 'rc_todo'), before.todo);
    assert.strictEqual(await count(db, ACC, 'rc_todo', 'gone_at IS NOT NULL'), 0);
    assert.strictEqual(await count(db, ACC, 'rc_course_notice'), before.notices);
    assert.strictEqual(await count(db, ACC, 'rc_course_notice', 'scope = ?', ['portal']), 1);
    assert.strictEqual(await count(db, ACC, 'rc_material'), before.materials);
    assert.deepStrictEqual((await db.query(ACC, 'SELECT course_id, title FROM rc_course')).map(r => [r.course_id, r.title]), [['C1', '과목1 새 이름']]);
    for (const src of ['lms_todo', 'lms_portal_notices']) {
      const st = await syncState(db, ACC, src);
      assert.strictEqual(st.sync_gen, 1, src);
      assert.strictEqual(st.last_ok_at, clock - 1000, src);
      assert.strictEqual(st.last_fail_at, clock, src);
      assert.strictEqual(st.error_code, 'fetch_failed', src);
    }
    const cs = await syncState(db, ACC, 'lms_courses');
    assert.strictEqual(cs.sync_gen, 2);
    assert.strictEqual(cs.error_code, null);
    // 다음에 성공하면 실패 코드가 지워짐
    clock += 1000;
    await shadowWriteLmsSync(USER, input(), { db, now });
    assert.strictEqual((await syncState(db, ACC, 'lms_todo')).error_code, null);
  });

  // ---- 5. 공지 본문 ----
  await test('공지 본문: 목록 재동기화가 받아 둔 본문을 지우지 않음, 사라진 공지 본문 정리, 상세 갱신', async () => {
    const db = freshDb();
    const withBody = notice('N1', '과목 공지', { fullBody: '<p>본문</p>', attachments: ['a.pdf'], summaryLines: ['줄1', '줄2'] });
    await shadowWriteLmsSync(USER, input({ todoNotices: [withBody, notice('N2', '두 번째')] }), { db, now });
    const body = async id => (await db.query(ACC, 'SELECT body_html, attachments_json FROM rc_course_notice_body WHERE notice_id = ?', [id]))[0];
    assert.deepStrictEqual({ ...(await body('N1')) }, { body_html: '<p>본문</p>', attachments_json: '["a.pdf"]' });
    assert.strictEqual(await body('N2'), undefined, '목록 기본값(본문 = 제목)은 본문 행을 만들지 않음');
    const row = (await db.query(ACC, 'SELECT summary_lines, raw_json, posted_at FROM rc_course_notice WHERE notice_id = ?', ['N1']))[0];
    assert.strictEqual(row.summary_lines, '줄1\n줄2');
    assert.ok(!('fullBody' in JSON.parse(row.raw_json)) && !('attachments' in JSON.parse(row.raw_json)));
    assert.strictEqual(row.posted_at, new Date(2099, 2, 2).getTime());

    // 목록만 다시 받음(본문 = 제목, 첨부 없음) → 본문 유지
    clock += 1000;
    await shadowWriteLmsSync(USER, input({ todoNotices: [notice('N1', '과목 공지'), notice('N2', '두 번째')] }), { db, now });
    assert.deepStrictEqual({ ...(await body('N1')) }, { body_html: '<p>본문</p>', attachments_json: '["a.pdf"]' });

    // 상세 갱신: 목록에 있는 N2만, 없는 N9는 무시
    clock += 1000;
    const detail = notice('N2', '두 번째(수정)', { author: '교수', fullBody: '긴급 휴강 안내', isUrgent: true, summaryLines: ['휴강'] });
    assert.strictEqual(await shadowWriteNoticeDetails(USER, [detail, notice('N9', '없는 공지', { fullBody: '본문' })], { db, now }), true);
    const n2 = (await db.query(ACC, 'SELECT title, author, is_urgent, summary_lines, scope, sync_gen, fetched_at FROM rc_course_notice WHERE notice_id = ?', ['N2']))[0];
    assert.deepStrictEqual({ ...n2 }, { title: '두 번째(수정)', author: '교수', is_urgent: 1, summary_lines: '휴강', scope: 'lms_todo', sync_gen: 2, fetched_at: clock });
    assert.strictEqual((await body('N2')).body_html, '긴급 휴강 안내');
    assert.strictEqual(await count(db, ACC, 'rc_course_notice', 'notice_id = ?', ['N9']), 0);
    assert.strictEqual(await body('N9'), undefined);
    // 같은 공지 상세를 다시 → 갱신
    await shadowWriteNoticeDetails(USER, [{ ...detail, fullBody: '바뀐 본문' }], { db, now });
    assert.strictEqual((await body('N2')).body_html, '바뀐 본문');
    const snap = await readLmsSnapshot(db, ACC);
    const s2 = snap.notices.find(n => n.id === 'N2');
    assert.strictEqual(s2.fullBody, '바뀐 본문');
    assert.strictEqual(s2.title, '두 번째(수정)');

    // N1이 목록에서 사라짐 → 공지와 본문 모두 정리 (포털 scope는 그대로)
    clock += 1000;
    await shadowWriteLmsSync(USER, input({ todoNotices: [notice('N2', '두 번째(수정)')] }), { db, now });
    assert.strictEqual(await count(db, ACC, 'rc_course_notice', 'notice_id = ?', ['N1']), 0);
    assert.strictEqual(await body('N1'), undefined);
    assert.strictEqual((await body('N2')).body_html, '바뀐 본문');
    assert.strictEqual(await count(db, ACC, 'rc_course_notice', 'scope = ?', ['portal']), 1);
  });

  // ---- 6. 복원·계정 ----
  await test('readLmsSnapshot 복원 + 게스트 건너뜀 + isCurrent=false면 기록 안 함', async () => {
    const db = freshDb();
    const inp = input();
    await shadowWriteLmsSync(USER, inp, { db, now });
    const snap = await readLmsSnapshot(db, ACC);
    const byId = list => JSON.parse(JSON.stringify(list)).sort((a, b) => (a.id < b.id ? -1 : 1));
    assert.deepStrictEqual(snap.courses.map(c => c.course_id), ['C1', 'C2']);
    assert.deepStrictEqual(snap.courses[0], inp.courses[0]);
    assert.deepStrictEqual(byId(snap.assignments), byId(inp.assignments));
    assert.deepStrictEqual(byId(snap.lectures), byId(inp.lectures));
    assert.deepStrictEqual(byId(snap.notices), byId([...inp.portalNotices, ...inp.todoNotices]));
    assert.deepStrictEqual(byId(snap.materials), byId(inp.materials));
    assert.strictEqual((await db.query(ACC, "SELECT kind FROM rc_todo WHERE item_id = 'C1_quiz_Q'"))[0].kind, 'quiz');

    assert.deepStrictEqual(await shadowWriteLmsSync('', inp, { db, now }), { written: [], failed: [], skipped: 'guest' });
    assert.strictEqual(await count(db, GUEST_SCOPE, 'rc_todo'), 0);
    const r = await shadowWriteLmsSync(OTHER, inp, { db, now, isCurrent: () => false });
    assert.strictEqual(r.skipped, 'not_current');
    assert.strictEqual(await count(db, ACC2, 'rc_todo'), 0);
    // 시작할 땐 현재 계정이었는데 기록 직전에 바뀜 → 기록 안 함, 실패 기록도 없음
    let calls = 0;
    const r2 = await shadowWriteLmsSync(OTHER, inp, { db, now, isCurrent: () => ++calls === 1 });
    assert.ok(calls > 1);
    assert.strictEqual(r2.skipped, 'not_current');
    assert.deepStrictEqual(r2.written, []);
    assert.strictEqual(await count(db, ACC2, 'rc_todo'), 0);
    assert.strictEqual(await count(db, ACC2, 'sync_state', 'last_fail_at IS NOT NULL'), 0);
  });

  await test('로그아웃: 그 계정 파일만 지우고 게스트·다른 계정은 유지, 빈 아이디는 건너뜀', async () => {
    const db = freshDb();
    await db.query(GUEST_SCOPE, 'SELECT 1'); // 게스트 파일 만들기
    await shadowWriteLmsSync(USER, input(), { db, now });
    await shadowWriteLmsSync(OTHER, input(), { db, now });
    const fileA = db.resolvePath(ACC);
    const fileB = db.resolvePath(ACC2);
    const fileG = db.resolvePath(GUEST_SCOPE);
    assert.ok(fs.existsSync(fileA) && fs.existsSync(fileB) && fs.existsSync(fileG));
    assert.strictEqual(await shadowDeleteAccountOnLogout('', { db }), false);
    assert.strictEqual(await shadowDeleteAccountOnLogout(null, { db }), false);

    // 진행 중인 쓰기를 기다린 뒤 지움 → 지운 뒤 파일이 다시 생기지 않음
    const pending = shadowWriteLmsSync(` ${USER.toUpperCase()} `, input(), { db, now });
    const deleted = await shadowDeleteAccountOnLogout(USER, { db });
    await pending.catch(() => undefined);
    assert.strictEqual(deleted, true);
    for (const suf of ['', '-wal', '-shm', '-journal']) assert.ok(!fs.existsSync(fileA + suf), `계정 파일${suf} 남음`);
    assert.ok(fs.existsSync(fileB), '다른 계정 파일 유지');
    assert.ok(fs.existsSync(fileG), '게스트 파일 유지');
    assert.strictEqual(await count(db, ACC2, 'rc_todo') > 0, true);
    // 다시 로그인하면 새 파일로 다시 쓸 수 있음
    await shadowWriteLmsSync(USER, input(), { db, now });
    assert.strictEqual((await syncState(db, ACC, LMS_SOURCES.todo)).sync_gen, 1);
  });

  console.log(`  -> remote cache PASSED (${passed} tests)`);
} finally {
  for (const db of opened) {
    try {
      db.close();
    } catch {}
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
