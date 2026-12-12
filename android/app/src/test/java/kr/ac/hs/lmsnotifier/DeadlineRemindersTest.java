package kr.ac.hs.lmsnotifier;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.List;
import kr.ac.hs.lmsnotifier.TodoListParser.TodoItem;
import org.junit.Test;

/** 백그라운드 확인 결과를 마감 알림 목록에 반영하는 규칙 (DeadlineReminders.merge). 실행: cd android && ./gradlew testDebugUnitTest */
public class DeadlineRemindersTest {
    private static final long NOW = TodoListParser.parseDeadlineMs("2026.10.14 12:00:00");

    private static DeadlineReminders.Item reminder(String id, String dateStr) {
        DeadlineReminders.Item it = new DeadlineReminders.Item();
        it.id = id;
        it.kind = DeadlineReminders.KIND_ASSIGNMENT;
        it.courseNm = "과목";
        it.title = "보고서";
        it.deadlineStr = dateStr;
        it.deadlineMs = TodoListParser.parseDeadlineMs(dateStr);
        return it;
    }

    private static List<DeadlineReminders.Item> saved(DeadlineReminders.Item... items) {
        return new ArrayList<>(Arrays.asList(items));
    }

    private static List<TodoItem> pending(String id, String dateStr) {
        return Collections.singletonList(new TodoItem(id, "tab5", "C1", "과목", "보고서", dateStr, true));
    }

    @Test
    public void extendedDeadlineMovesReminder() {
        DeadlineReminders.MergeResult r = DeadlineReminders.merge(
                saved(reminder("C1_assignment_1", "2026.10.15 23:59")),
                pending("C1_assignment_1", "2026.10.20 23:59"), Collections.emptySet(), NOW);
        assertEquals(1, r.updated);
        assertEquals(0, r.added);
        assertEquals(1, r.next.size());
        assertEquals(TodoListParser.parseDeadlineMs("2026.10.20 23:59"), r.next.get(0).deadlineMs);
        assertEquals("2026.10.20 23:59", r.next.get(0).deadlineStr);
        assertTrue(r.changed());
    }

    @Test
    public void extendedAfterOldDeadlinePassed() {
        // 옛 마감(어제)이 지난 뒤에 연장돼도 목록에 남아 있던 항목을 새 마감으로
        DeadlineReminders.MergeResult r = DeadlineReminders.merge(
                saved(reminder("C1_assignment_1", "2026.10.13 23:59")),
                pending("C1_assignment_1", "2026.10.20 23:59"), Collections.emptySet(), NOW);
        assertEquals(1, r.updated);
        assertEquals(TodoListParser.parseDeadlineMs("2026.10.20 23:59"), r.next.get(0).deadlineMs);
    }

    @Test
    public void sameDeadlineIsLeftAlone() {
        DeadlineReminders.MergeResult r = DeadlineReminders.merge(
                saved(reminder("C1_assignment_1", "2026.10.15 23:59")),
                pending("C1_assignment_1", "2026.10.15 23:59"), Collections.emptySet(), NOW);
        assertEquals(0, r.updated);
        assertFalse(r.changed());
    }

    @Test
    public void completedIsRemovedAndNewIsAdded() {
        DeadlineReminders.MergeResult r = DeadlineReminders.merge(
                saved(reminder("C1_assignment_1", "2026.10.15 23:59")),
                pending("C1_assignment_2", "2026.10.16 23:59"), Collections.singleton("C1_assignment_1"), NOW);
        assertEquals(1, r.removed.size());
        assertEquals(1, r.added);
        assertEquals(1, r.next.size());
        assertEquals("C1_assignment_2", r.next.get(0).id);
    }

    @Test
    public void deadlineSecondsMatchApp() {
        // 앱(lmsScraper.ts parseLectureDeadline)과 같은 규칙: 시:분만 있으면 0초, 날짜만 있으면 23:59:59
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(TodoListParser.parseDeadlineMs("2026.10.15 23:59"));
        assertEquals(0, c.get(Calendar.SECOND));
        c.setTimeInMillis(TodoListParser.parseDeadlineMs("2026.10.15"));
        assertEquals(23, c.get(Calendar.HOUR_OF_DAY));
        assertEquals(59, c.get(Calendar.MINUTE));
        assertEquals(59, c.get(Calendar.SECOND));
    }

    @Test
    public void scheduleItemSurvivesMerge() {
        // 학사일정은 앱만 넘기고 LMS 목록에는 없음 → 워커가 합칠 때 지우면 안 됨
        DeadlineReminders.Item sc = reminder("hp_schedule_2864", "2026.10.20 18:00");
        sc.kind = DeadlineReminders.KIND_SCHEDULE;
        sc.courseNm = "";
        DeadlineReminders.MergeResult r = DeadlineReminders.merge(
                saved(sc), pending("C1_assignment_2", "2026.10.16 23:59"), Collections.singleton("C1_assignment_1"), NOW);
        assertEquals(0, r.removed.size());
        assertEquals(2, r.next.size());
        assertEquals(DeadlineReminders.KIND_SCHEDULE, r.next.get(0).kind);
        assertEquals("news:schedule", DeadlineReminders.openTarget(sc));
        assertEquals("📅 [학사일정] 내일 마감", DeadlineReminders.notificationTitle(sc, DeadlineReminders.SLOT_D1));
        assertEquals("⏰ [과목] 마감 하루 전",
                DeadlineReminders.notificationTitle(reminder("x", "2026.10.20 18:00"), DeadlineReminders.SLOT_D1));
    }

    /** 위젯 글자: 마감 시각, 확인 시각, 높이에 맞춘 줄 수 (NOW = 2026-10-14 수요일) */
    @Test
    public void widgetTexts() {
        assertEquals("오늘 23:59", DeadlineWidgetProvider.timeText(TodoListParser.parseDeadlineMs("2026.10.14 23:59:00"), NOW));
        assertEquals("내일 09:00", DeadlineWidgetProvider.timeText(TodoListParser.parseDeadlineMs("2026.10.15 09:00:00"), NOW));
        assertEquals("화 18:00", DeadlineWidgetProvider.timeText(TodoListParser.parseDeadlineMs("2026.10.20 18:00:00"), NOW));
        assertEquals("10/21 18:00", DeadlineWidgetProvider.timeText(TodoListParser.parseDeadlineMs("2026.10.21 18:00:00"), NOW));
        long checked = TodoListParser.parseDeadlineMs("2026.10.14 10:36:00");
        assertEquals("외 3건, 10:36 확인", DeadlineWidgetProvider.meta(3, checked, false, NOW));
        assertEquals("10:36 확인", DeadlineWidgetProvider.meta(0, checked, false, NOW));
        assertEquals("확인 못 함, 10:36 기준", DeadlineWidgetProvider.meta(3, checked, true, NOW));
        assertEquals("", DeadlineWidgetProvider.meta(0, 0, true, NOW));
        assertEquals(3, DeadlineWidgetProvider.rowsForHeight(0, 1f));
        assertEquals(1, DeadlineWidgetProvider.rowsForHeight(110, 1f));
        assertEquals(3, DeadlineWidgetProvider.rowsForHeight(190, 1f));
        assertEquals(2, DeadlineWidgetProvider.rowsForHeight(190, 1.3f));
    }
}
