import { HttpClient } from './httpClient';
import { USER_AGENT } from './lmsAuth';
import { debugLog } from './debugLog';
import type { AcademicEvent, HomepageData, HomepageNotice } from '../types';
import { BASE_SOURCES, sourceById } from '../data/schoolSources';

/**
 * 학교 홈페이지(www.hs.ac.kr) 학사일정·게시판 공지. 로그인이 필요 없고 SSO 세션과 무관하다.
 * 서버가 gzip·ETag를 지원하지 않으므로 요청 횟수를 앱에서 제한한다(학사일정 하루 1번, 공지 2시간에 1번).
 * 상세: docs/research-2026-11.md 2.1, 5.1
 */
export const HOMEPAGE_BASE = 'https://www.hs.ac.kr';

/**
 * 처음부터 받아 오던 게시판 (소식 > 학교 공지 기본 칩): 일반 24, 행사 273, 학사 274, 장학 275, 취업 276.
 * 출처 전체 목록은 data/schoolSources.ts. 새 글 알림은 학생이 출처별로 켠 것만 (config.schoolBoardAlerts, 기본 모두 꺼짐)
 */
export const HOMEPAGE_BOARDS: { id: string; name: string; menuId: string }[] = BASE_SOURCES.map(s => ({
  id: s.id,
  name: s.name,
  menuId: s.menuId!,
}));

/**
 * 공지 글을 브라우저로 열 주소. `/bbs/{site}/{id}/{no}/artclView.do`는 본문 조각이라
 * 휴대폰에서 PC 화면처럼 보이고 긴 줄이 잘림 → 홈페이지 목록에서 누를 때와 같은 반응형 화면
 * `/{site}/{menuId}/subview.do?enc=base64("fnct1|@@|" + 인코딩한 글 주소 + "|@@|")`로 연다.
 * 저장된 공지의 url은 예전 주소일 수 있어 K2Web 글은 열 때마다 이 함수로 만든다.
 * 바깥 기사(언론 보도)는 그 기사 주소, K2Web이 아닌 사이트는 목록에서 만든 url을 그대로.
 */
export function noticeViewUrl(n: { boardId: string; artclNo: string; url?: string; extUrl?: string }): string {
  if (n.extUrl) return n.extUrl;
  const src = sourceById(n.boardId);
  if (src && src.kind !== 'k2') return n.url || ''; // K2Web이 아니면 목록에서 만든 주소만 쓸 수 있음
  // 모르는 게시판: 'site/bbs' 또는 번호만(kor). layout=unknown이면 서버가 알맞은 화면으로 302
  const [site, bbs] = src?.site ? [src.site, src.bbs!] : n.boardId.includes('/') ? n.boardId.split('/') : ['kor', n.boardId];
  const path = `/bbs/${site}/${bbs}/${n.artclNo}/artclView.do`;
  if (!src?.menuId) return `${HOMEPAGE_BASE}${path}?layout=unknown`;
  const enc = btoa(`fnct1|@@|${encodeURIComponent(`${path}?`)}`);
  return `${HOMEPAGE_BASE}/${site}/${src.menuId}/subview.do?enc=${encodeURIComponent(enc)}`;
}

export const SCHEDULE_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const NOTICE_INTERVAL_MS = 2 * 60 * 60 * 1000;
const NOTICE_ROWS = 5;

export const EMPTY_HOMEPAGE: HomepageData = { schedules: {}, notices: {}, lastSeenArtclNo: {} };

const decode = (s: string) =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (m, d) => fromCode(d, m))
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

/** 숫자 엔티티(&#128226; &#x27;) → 글자. 범위 밖이면 원문 그대로 */
export function fromCode(d: string, raw: string): string {
  const n = d[0] === 'x' || d[0] === 'X' ? parseInt(d.slice(1), 16) : Number(d);
  return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : raw;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * yearSchdul 응답 HTML → 일정 목록.
 * 날짜는 "MM-DD (요일)" 또는 "MM-DD (요일) ~ MM-DD (요일)"로 연도가 없어서 요청한 연도를 붙이고,
 * 종료 월이 시작 월보다 작으면(12-15 ~ 01-06) 종료일을 다음 해로 본다.
 */
export function parseYearSchedule(html: string, year: number): AcademicEvent[] {
  const events: AcademicEvent[] = [];
  const re = /<dt>\s*<span[^>]*>([\s\S]*?)<\/span>\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html || ''))) {
    const rawDate = decode(m[1]);
    const dates = [...rawDate.matchAll(/(\d{1,2})-(\d{1,2})/g)].map(d => [Number(d[1]), Number(d[2])]);
    if (dates.length === 0) continue;
    const [sm, sd] = dates[0];
    const [em, ed] = dates[dates.length - 1];
    const endYear = em < sm ? year + 1 : year;
    const title = decode(m[2]);
    if (!title) continue;
    const startDate = `${year}-${pad(sm)}-${pad(sd)}`;
    const endDate = `${endYear}-${pad(em)}-${pad(ed)}`;
    const idMatch = m[2].match(/set_layer\(\s*'(\d+)'/);
    events.push({
      id: idMatch ? idMatch[1] : `${startDate}_${title}`,
      title,
      startDate,
      endDate,
      rawDate,
    });
  }
  return events;
}

/**
 * artclList 응답 HTML → 공지 목록 (고정 공지는 pinned). 게시판 모양이 두 가지:
 * - 표형: `<tbody><tr>` 행, 제목 `_artclTdTitle`(본문은 <strong>), 작성자·날짜 칸
 * - 카드형(학과 게시판 일부): `<li><a class="artclLinkView">`, 제목 `.artclTitle`, 작성자 `<dt>작성자</dt><dd>`. 날짜 없음
 * 글 번호는 `jf_viewArtcl('site', 'bbs', '번호'[, '바깥 주소'])` 또는 href에서. 언론 보도는 href가 '#'이고 넷째 인자가 기사 주소.
 */
export function parseBoardList(html: string, boardId: string): HomepageNotice[] {
  const out: HomepageNotice[] = [];
  const src = html || '';
  const isArticle = (r: string) => /jf_viewArtcl\(|\/artclView\.do/.test(r);
  // 표형: 글 링크가 있는 <tr>. 카드형 글의 본문 미리보기에 <table>이 들어 있을 수 있어,
  // <tbody>가 있다는 것만으로 표형이라 보지 않고 글 행이 있는지로 가른다
  const tbody = src.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/);
  const tableRows = tbody ? tbody[1].split(/<tr\b/).slice(1).filter(isArticle) : [];
  const card = tableRows.length === 0 && /class="artclLinkView"/.test(src);
  if (tableRows.length === 0 && !card) return out;
  const rows = card ? src.split(/<li\b/).slice(1).filter(r => /class="artclLinkView"/.test(r)) : tableRows;
  for (const row of rows) {
    const call = row.match(/jf_viewArtcl\('[^']*',\s*'\d+',\s*'(\d+)'(?:,\s*'([^']*)')?\)/);
    const href = row.match(/href="[^"]*\/bbs\/[A-Za-z_0-9]+\/\d+\/(\d+)\/artclView\.do[^"]*"/);
    const artclNo = call?.[1] || href?.[1];
    if (!artclNo) continue;
    let title: string;
    if (card) {
      const t = row.match(/class="artclTitle"[^>]*>([\s\S]*?)<\/div>/);
      title = decode(t ? t[1] : '');
    } else {
      const strong = row.match(/<strong>([\s\S]*?)<\/strong>/);
      const titleCell = row.match(/class="_artclTdTitle"[^>]*>([\s\S]*?)<\/td>/);
      title = decode(strong ? strong[1] : titleCell ? titleCell[1].replace(/<span[\s\S]*?<\/span>/g, '') : '');
    }
    const cell = (cls: string) => {
      const c = row.match(new RegExp(`class="${cls}"[^>]*>([\\s\\S]*?)</td>`));
      return c ? decode(c[1]) : '';
    };
    const writer = card ? row.match(/<dt>\s*작성자\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/) : null;
    const ext = call?.[2]?.replace(/&amp;/g, '&');
    const extUrl = ext && /^https?:\/\//.test(ext) ? ext : undefined;
    const n: HomepageNotice = {
      boardId,
      artclNo,
      title,
      author: card ? (writer ? decode(writer[1]) : '') : cell('_artclTdWriter'),
      dateStr: card ? '' : cell('_artclTdRdate'),
      pinned: /_artclNotice/.test(row),
      url: '',
    };
    if (extUrl) n.extUrl = extUrl;
    n.url = noticeViewUrl(n);
    out.push(n);
  }
  return out;
}

/**
 * 새 글 판단: 이전에 본 가장 큰 글 번호보다 큰 일반 글.
 * 처음 받는 게시판(기록 없음)은 알리지 않고 기준만 잡는다. 새 글을 바로 고정하는 경우가 있어 고정 공지도 포함한다.
 */
export function findNewNotices(notices: HomepageNotice[], lastSeen: number | undefined): HomepageNotice[] {
  if (!lastSeen) return [];
  const seen = new Set<string>();
  return notices.filter(n => {
    if (Number(n.artclNo) <= lastSeen || seen.has(n.artclNo)) return false;
    seen.add(n.artclNo);
    return true;
  });
}

/** 받아 올 학사일정 연도: 올해, 11~12월엔 다음 해도 */
export function scheduleYears(now: Date): number[] {
  const y = now.getFullYear();
  return now.getMonth() >= 10 ? [y, y + 1] : [y];
}

// Accept-Language가 없으면 요일이 영어("Tue")로 옴
const headers = {
  'User-Agent': USER_AGENT,
  Referer: `${HOMEPAGE_BASE}/kor/index.do`,
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

export async function fetchYearSchedule(year: number): Promise<AcademicEvent[]> {
  const resp = await HttpClient.get({
    url: `${HOMEPAGE_BASE}/schdulmanage/kor/101/yearSchdul`,
    params: { year: String(year) },
    headers,
  });
  if (resp.status && resp.status >= 400) throw new Error(`학사일정 HTTP ${resp.status}`);
  return parseYearSchedule(String(resp.data ?? ''), year);
}

/** K2Web 게시판 첫 쪽. boardId는 출처 id ('24', 'domitory/1371') */
export async function fetchBoard(boardId: string): Promise<HomepageNotice[]> {
  const src = sourceById(boardId);
  const [site, bbs] = src?.site ? [src.site, src.bbs!] : boardId.includes('/') ? boardId.split('/') : ['kor', boardId];
  const resp = await HttpClient.get({
    url: `${HOMEPAGE_BASE}/bbs/${site}/${bbs}/artclList.do`,
    params: { page: '1', row: String(NOTICE_ROWS) },
    headers,
  });
  if (resp.status && resp.status >= 400) throw new Error(`게시판 ${boardId} HTTP ${resp.status}`);
  return parseBoardList(String(resp.data ?? ''), boardId);
}

export interface HomepageSyncResult {
  data: HomepageData;
  /** 모든 게시판의 새 글 (알릴지는 호출한 쪽이 게시판별 설정으로 고름) */
  newNotices: HomepageNotice[];
  changed: boolean;
}

/**
 * 기한이 지난 것만 다시 받는다 (학사일정 하루 1번, 공지 2시간에 1번). force면 기한 무시.
 * 게시판·연도 하나가 실패해도 이전 데이터를 남기고 나머지는 갱신한다.
 */
export async function syncHomepage(
  prev: HomepageData | undefined,
  now: Date = new Date(),
  force = false
): Promise<HomepageSyncResult> {
  const base: HomepageData = {
    schedules: { ...(prev?.schedules || {}) },
    notices: { ...(prev?.notices || {}) },
    lastSeenArtclNo: { ...(prev?.lastSeenArtclNo || {}) },
    scheduleFetchedAt: prev?.scheduleFetchedAt,
    noticesFetchedAt: prev?.noticesFetchedAt,
  };
  const nowMs = now.getTime();
  const newNotices: HomepageNotice[] = [];
  let changed = false;

  const scheduleDue = force || !base.scheduleFetchedAt || nowMs - base.scheduleFetchedAt >= SCHEDULE_INTERVAL_MS;
  const noticesDue = force || !base.noticesFetchedAt || nowMs - base.noticesFetchedAt >= NOTICE_INTERVAL_MS;

  const tasks: Promise<void>[] = [];
  if (scheduleDue) {
    const years = scheduleYears(now);
    tasks.push(
      Promise.allSettled(years.map(y => fetchYearSchedule(y))).then(results => {
        let ok = false;
        results.forEach((r, i) => {
          if (r.status === 'fulfilled') {
            // 다음 해는 일부만 등록돼 비어 있을 수 있음 → 빈 결과도 저장
            base.schedules[String(years[i])] = r.value;
            ok = true;
          } else {
            debugLog('homepage', '학사일정 실패', { year: years[i], error: String(r.reason?.message || r.reason) });
          }
        });
        // 2년 전 이전 일정은 정리
        for (const y of Object.keys(base.schedules)) {
          if (Number(y) < now.getFullYear() - 1) delete base.schedules[y];
        }
        if (ok) {
          base.scheduleFetchedAt = nowMs;
          changed = true;
        }
      })
    );
  }
  if (noticesDue) {
    tasks.push(
      Promise.allSettled(HOMEPAGE_BOARDS.map(b => fetchBoard(b.id))).then(results => {
        let ok = false;
        results.forEach((r, i) => {
          const board = HOMEPAGE_BOARDS[i];
          if (r.status !== 'fulfilled') {
            debugLog('homepage', '게시판 실패', { board: board.id, error: String(r.reason?.message || r.reason) });
            return;
          }
          const list = r.value;
          if (list.length === 0) return; // 페이지 구조가 바뀌었거나 빈 응답 → 기존 데이터 유지
          ok = true;
          const lastSeen = base.lastSeenArtclNo[board.id];
          newNotices.push(...findNewNotices(list, lastSeen));
          const maxNo = Math.max(...list.map(n => Number(n.artclNo) || 0));
          base.lastSeenArtclNo[board.id] = Math.max(lastSeen || 0, maxNo);
          base.notices[board.id] = list;
        });
        if (ok) {
          base.noticesFetchedAt = nowMs;
          changed = true;
        }
      })
    );
  }
  await Promise.all(tasks);
  if (changed) {
    debugLog('homepage', '홈페이지 갱신', {
      schedule: scheduleDue,
      notices: noticesDue,
      events: Object.values(base.schedules).reduce((s, l) => s + l.length, 0),
      newNotices: newNotices.length,
    });
  }
  return { data: base, newNotices, changed };
}

/**
 * 마감 알림을 거는 학사일정: 학생이 무언가 해야 하는 신청·등록·납부·휴복학·정정 일정.
 * '기간'만으로 고르면 기말고사기간·성적입력기간(교수 일정)까지 들어가서 뺐다.
 */
// 종합정보 신청 기간 쪽(DEADLINE_NAME_RE)과 맞춤: 겹치는 일정은 홈페이지 쪽만 알리므로 여기서 빠지면 양쪽 다 빠짐
const DEADLINE_TITLE_RE = /신청|등록|납부|휴학|복학|정정|이의|평가/;

/** 학사일정 마감 시각: 시간 정보가 없어서 종료일 18:00으로 둔다 (알림: 전날 18:00, 당일 15:00) */
export function scheduleDeadlineMs(e: AcademicEvent): number {
  const [y, m, d] = e.endDate.split('-').map(Number);
  return new Date(y, m - 1, d, 18, 0, 0).getTime();
}

/** 다가오는 마감 일정 (종료가 지나지 않은 신청·등록·납부 일정, 마감 순) */
export function upcomingScheduleDeadlines(data: HomepageData | undefined, nowMs: number = Date.now()): AcademicEvent[] {
  const seen = new Set<string>();
  const out: AcademicEvent[] = [];
  for (const list of Object.values(data?.schedules || {})) {
    for (const e of list) {
      if (!DEADLINE_TITLE_RE.test(e.title) || seen.has(e.id)) continue;
      if (scheduleDeadlineMs(e) <= nowMs) continue;
      seen.add(e.id);
      out.push(e);
    }
  }
  return out.sort((a, b) => scheduleDeadlineMs(a) - scheduleDeadlineMs(b));
}
