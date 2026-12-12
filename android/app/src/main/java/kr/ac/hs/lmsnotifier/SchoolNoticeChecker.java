package kr.ac.hs.lmsnotifier;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import kr.ac.hs.lmsnotifier.SchoolNoticeParser.Notice;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 앱이 꺼져 있을 때의 학교 새 글 알림 (BackgroundSyncWorker가 LMS 확인 뒤에 부름).
 * 학생이 알림을 켠 출처만, 앱과 같은 2시간 간격으로, 로그인 없이(쿠키를 직접 넣지 않음) 받는다.
 *
 * 본 글 번호(출처별 가장 큰 번호)는 앱과 나눠 쓴다: 앱은 setSchoolAlerts로 자기 기준을 넘기고(큰 값을 씀),
 * 새 글을 알리기 전에 getSchoolSeen으로 워커가 이미 알린 번호 이하를 뺀다. 기준이 없는 출처는 처음에 기록만 한다.
 */
final class SchoolNoticeChecker {
    private SchoolNoticeChecker() {}

    /** 알림을 켠 출처 [{id, name, kind, site, bbs, page}] (앱이 넘김, data/schoolSources.ts 모양) */
    static final String PREF_SOURCES = "school_sources";
    /** 출처별 새 글 기준 번호 {id: number}: 워커가 본 번호와 앱이 넘긴 번호 중 큰 값 */
    static final String PREF_SEEN = "school_seen";
    /**
     * 워커가 직접 받아 본(알린) 번호만 {id: number}. 앱의 getSchoolSeen은 이것만 받는다:
     * 기준 번호(PREF_SEEN)를 주면 앱이 방금 넘긴 자기 번호 때문에 자기 새 글 알림을 스스로 막음 (9a-3 리뷰)
     */
    static final String PREF_NOTIFIED = "school_notified";
    static final String PREF_CHECKED_AT = "school_checked_at";
    /** 앱의 NOTICE_INTERVAL_MS와 같음 */
    static final long INTERVAL_MS = 2 * 60 * 60 * 1000L;
    /** 한 번에 쓰는 시간 상한. 넘으면 남은 출처는 다음 실행에 (워커 실행 제한·LMS 확인과 겹치지 않게) */
    private static final long TIME_BUDGET_MS = 2 * 60 * 1000L;
    /** 응답 크기 상한 (이상한 응답으로 메모리가 모자라지 않게) */
    private static final int MAX_BODY_BYTES = 4 * 1024 * 1024;
    /** 이보다 많으면 알림 하나로 묶음 (useLmsSync.refreshHomepage와 같음) */
    private static final int BUNDLE_OVER = 3;
    /** K2Web 목록 줄 수 (homepageScraper.NOTICE_ROWS) */
    private static final int K2_ROWS = 5;
    /** configure(플러그인 스레드)와 run(워커 스레드)이 같은 기록을 읽고 고치므로 함께 잠금 */
    private static final Object LOCK = new Object();

    private static final String HOMEPAGE = "https://www.hs.ac.kr";
    private static final String HSLIB = "https://hslib.hs.ac.kr";
    private static final String SW = "https://swuniv.hs.ac.kr";
    private static final String JOB = "https://job.hs.ac.kr";
    private static final String HIM = "https://him.hs.ac.kr";
    private static final String USER_AGENT =
            "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
    private static final Pattern CHARSET = Pattern.compile("(?i)charset=\"?([\\w.-]+)");

    /** 앱이 넘긴 출처 목록과 기준 번호 저장. 목록에서 빠진 출처의 기록은 지워 다시 켜면 기준부터 잡게 함 */
    static void configure(Context context, JSONArray sources, JSONObject appSeen) {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONObject seen = readMap(prefs, PREF_SEEN);
            JSONObject notified = readMap(prefs, PREF_NOTIFIED);
            JSONObject nextSeen = new JSONObject();
            JSONObject nextNotified = new JSONObject();
            for (int i = 0; i < sources.length(); i++) {
                JSONObject s = sources.optJSONObject(i);
                if (s == null) continue;
                String id = s.optString("id", "");
                if (id.isEmpty()) continue;
                long v = Math.max(seen.optLong(id, 0L), appSeen == null ? 0L : appSeen.optLong(id, 0L));
                putPositive(nextSeen, id, v);
                putPositive(nextNotified, id, notified.optLong(id, 0L));
            }
            prefs.edit()
                    .putString(PREF_SOURCES, sources.toString())
                    .putString(PREF_SEEN, nextSeen.toString())
                    .putString(PREF_NOTIFIED, nextNotified.toString())
                    .commit();
        }
    }

    static JSONObject readMap(SharedPreferences prefs, String key) {
        try {
            return new JSONObject(prefs.getString(key, "{}"));
        } catch (org.json.JSONException e) {
            return new JSONObject();
        }
    }

    private static void putPositive(JSONObject o, String id, long v) {
        if (v <= 0) return;
        try {
            o.put(id, v);
        } catch (org.json.JSONException ignored) {
        }
    }

    private static JSONArray readSources(SharedPreferences prefs) {
        try {
            return new JSONArray(prefs.getString(PREF_SOURCES, "[]"));
        } catch (org.json.JSONException e) {
            return new JSONArray();
        }
    }

    private static boolean hasSource(JSONArray sources, String id) {
        for (int i = 0; i < sources.length(); i++) {
            JSONObject s = sources.optJSONObject(i);
            if (s != null && id.equals(s.optString("id", ""))) return true;
        }
        return false;
    }

    /** 2시간이 지났으면 켠 출처를 확인하고 새 글을 알림. intervalMs: 디버그 테스트 모드에선 더 짧게 */
    static void run(Context context, boolean pushOn, long intervalMs) {
        SharedPreferences prefs = prefs(context);
        JSONArray sources;
        synchronized (LOCK) {
            sources = readSources(prefs);
        }
        if (sources.length() == 0) return;
        long now = System.currentTimeMillis();
        long last = prefs.getLong(PREF_CHECKED_AT, 0L);
        if (last > 0 && now - last < intervalMs && now >= last) return;

        List<Notice> fresh = new ArrayList<>();
        List<String> names = new ArrayList<>();
        // 새 글을 찾은 출처의 번호는 알림을 보낸 뒤에 저장 (그 사이 프로세스가 끝나면 다음에 다시 알림)
        Map<String, Long> pending = new HashMap<>();
        int ok = 0;
        int failed = 0;
        int seeded = 0;
        boolean cut = false;
        for (int i = 0; i < sources.length(); i++) {
            if (System.currentTimeMillis() - now > TIME_BUDGET_MS) {
                cut = true;
                break;
            }
            JSONObject src = sources.optJSONObject(i);
            if (src == null) continue;
            String id = src.optString("id", "");
            List<Notice> list;
            try {
                list = fetch(src);
            } catch (Exception | StackOverflowError e) {
                failed++;
                DebugLog.log(context, "school", id + " failed: " + e.getClass().getSimpleName());
                continue;
            }
            if (list.isEmpty()) continue; // 구조가 바뀌었거나 빈 응답 → 기준 유지
            ok++;
            synchronized (LOCK) {
                // 받는 사이 알림을 끈 출처는 버림 (기록도 되살리지 않음). 앱이 그 사이 올린 기준도 여기서 읽음
                if (!hasSource(readSources(prefs), id)) continue;
                long lastSeen = readMap(prefs, PREF_SEEN).optLong(id, 0L);
                long max = Math.max(lastSeen, SchoolNoticeParser.maxNo(list));
                List<Notice> found = SchoolNoticeParser.findNew(list, lastSeen);
                if (lastSeen <= 0) seeded++;
                for (Notice n : found) {
                    fresh.add(n);
                    names.add(src.optString("name", "학교"));
                }
                if (found.isEmpty()) save(prefs, id, max);
                else pending.put(id, max);
            }
        }
        DebugLog.log(context, "school", "checked " + ok + "/" + sources.length() + " sources (failed " + failed
                + ", seeded " + seeded + (cut ? ", time limit" : "") + "), new " + fresh.size() + (pushOn ? "" : " (push off)"));
        if (pushOn && !fresh.isEmpty()) notifyNew(context, fresh, names);
        synchronized (LOCK) {
            for (Map.Entry<String, Long> e : pending.entrySet()) {
                if (hasSource(readSources(prefs), e.getKey())) save(prefs, e.getKey(), e.getValue());
            }
        }
        // 하나도 못 받았거나 시간 상한에 걸렸으면 다음 실행에서 다시 (2시간 기다리지 않음)
        if (ok > 0 && !cut) prefs.edit().putLong(PREF_CHECKED_AT, now).apply();
    }

    /** 기준 번호와 워커가 본 번호를 함께 올림 (LOCK 안에서) */
    private static void save(SharedPreferences prefs, String id, long max) {
        JSONObject seen = readMap(prefs, PREF_SEEN);
        JSONObject notified = readMap(prefs, PREF_NOTIFIED);
        putPositive(seen, id, Math.max(seen.optLong(id, 0L), max));
        putPositive(notified, id, Math.max(notified.optLong(id, 0L), max));
        prefs.edit().putString(PREF_SEEN, seen.toString()).putString(PREF_NOTIFIED, notified.toString()).commit();
    }

    private static void notifyNew(Context context, List<Notice> fresh, List<String> names) {
        String channel = BackgroundSyncWorker.CHANNEL_ID;
        String channelName = BackgroundSyncWorker.CHANNEL_NAME;
        String desc = "한신대학교 LMS 백그라운드 할일 알림";
        if (fresh.size() > BUNDLE_OVER) {
            StringBuilder seed = new StringBuilder("school|");
            for (Notice n : fresh) seed.append(n.sourceId).append('_').append(n.no).append('|');
            DeadlineReminders.post(context, channel, channelName, desc, seed.toString().hashCode() & 0x7FFFFFFF,
                    "🏫 학교 공지 새 글 " + fresh.size() + "건",
                    fresh.get(0).title + " 외 " + (fresh.size() - 1) + "건", "news:school", null);
            return;
        }
        for (int i = 0; i < fresh.size(); i++) {
            Notice n = fresh.get(i);
            String itemId = "hp_" + n.sourceId + "_" + n.no; // 앱이 보내는 알림과 같은 항목 id
            DeadlineReminders.post(context, channel, channelName, desc, ("school|" + itemId).hashCode() & 0x7FFFFFFF,
                    "🏫 [" + names.get(i) + "] 새 글", n.title, "news:school", itemId);
        }
    }

    /** 출처 하나의 첫 쪽 (services/schoolSources.ts fetchSource와 같은 주소) */
    static List<Notice> fetch(JSONObject src) throws java.io.IOException {
        String id = src.optString("id", "");
        String kind = src.optString("kind", "");
        switch (kind) {
            case "k2": {
                String site = src.optString("site", "kor");
                String bbs = src.optString("bbs", id);
                return SchoolNoticeParser.parseBoardList(
                        get(HOMEPAGE + "/bbs/" + site + "/" + bbs + "/artclList.do?page=1&row=" + K2_ROWS), id);
            }
            case "hslib":
                return SchoolNoticeParser.parseHslib(get(HSLIB + "/sb/" + src.optString("page", "default_notice") + "_list.mir"), id);
            case "swNotice":
                return SchoolNoticeParser.parseSwNotice(get(SW + "/bbs/board.php?bo_table=07_01"), id);
            case "swProgram":
                return SchoolNoticeParser.parseSwProgram(get(SW + "/06/01.php"), id);
            case "jobBoard":
                return SchoolNoticeParser.parseJob(post(JOB + "/api/board/getBoardContentSummaryList",
                        "isAvailable=1&isDeleted=0&page=1&count=10&includeBody=0&parentBoardContentId=-1&onlyAlwaysOnTop=0"
                                + "&ignoreAlwaysOnTop=1&withAlwaysOnTop=0&boardTypeCode=1&boardIdList=1000&language=ko"), id);
            case "jobPosting": {
                String form = "isExternal=0&isAvailable=1&isDeleted=0&page=1&count=10&language=ko";
                String plain = post(JOB + "/api/career/getJobPostingSummaryList", form);
                String picked = post(JOB + "/api/career/getJobPostingSummaryList", form + "&isRecommended=1");
                return SchoolNoticeParser.parseJobPostings(id, plain, picked);
            }
            case "rss":
                return SchoolNoticeParser.parseRss(get(HIM + "/rss/allArticle.xml"), id);
            default:
                return new ArrayList<>();
        }
    }

    private static String get(String url) throws java.io.IOException {
        return request("GET", url, null);
    }

    /** 일자리센터 API: 폼 POST, X-Requested-With가 있어야 JSON이 옴 */
    private static String post(String url, String form) throws java.io.IOException {
        return request("POST", url, form);
    }

    private static String request(String method, String url, String form) throws java.io.IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        try {
            conn.setRequestMethod(method);
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("User-Agent", USER_AGENT);
            conn.setRequestProperty("Accept-Language", "ko-KR,ko;q=0.9");
            if (form != null) {
                byte[] body = form.getBytes(StandardCharsets.UTF_8);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
                conn.setRequestProperty("X-Requested-With", "XMLHttpRequest");
                conn.setRequestProperty("Origin", JOB);
                conn.setRequestProperty("Referer", JOB + "/");
                conn.setFixedLengthStreamingMode(body.length);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(body);
                }
            }
            int code = conn.getResponseCode();
            if (code >= 400) throw new java.io.IOException("HTTP " + code);
            Charset cs = StandardCharsets.UTF_8;
            String type = conn.getContentType();
            Matcher m = CHARSET.matcher(type == null ? "" : type);
            if (m.find()) {
                try {
                    cs = Charset.forName(m.group(1));
                } catch (IllegalArgumentException ignored) {
                }
            }
            try (InputStream is = conn.getInputStream()) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] chunk = new byte[8192];
                int n;
                while ((n = is.read(chunk)) > 0) {
                    buf.write(chunk, 0, n);
                    if (buf.size() > MAX_BODY_BYTES) throw new java.io.IOException("response too large");
                }
                return new String(buf.toByteArray(), cs);
            }
        } finally {
            conn.disconnect();
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(BackgroundSyncWorker.PREFS_NAME, Context.MODE_PRIVATE);
    }

    /** 앱에 넘길 번호: 워커가 직접 받아 본(알린) 출처별 가장 큰 글 번호 {id: number} */
    static JSONObject seenForApp(Context context) {
        synchronized (LOCK) {
            return readMap(prefs(context), PREF_NOTIFIED);
        }
    }
}
