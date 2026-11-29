import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { UserConfig } from '../types';
import { HOMEPAGE_BOARDS } from '../services/homepageScraper';
import { SCHEDULE_CATEGORIES } from '../utils/schedule';
import { getBackgroundSyncStatus, BackgroundSyncStatus } from '../services/backgroundSync';
import { isDebugBuild } from '../services/debugLog';
import { isReleaseBuild } from '../services/buildPolicy';
import {
  getSystemStatus,
  openBatterySettings,
  openExactAlarmSettings,
  openNotificationSettings,
  SystemStatus,
} from '../services/appShell';
import { CheckRow, SectionTitle, ToggleRow, sectionClass } from './settingsUi';

interface NotificationSettingsViewProps {
  config: UserConfig;
  /** 바뀌는 즉시 저장 */
  onUpdate: (patch: Partial<UserConfig>) => Promise<void>;
}

/** 목록 설정(config의 id 배열)에 하나를 넣거나 빼기 */
const toggleId = (list: string[] | undefined, id: string, on: boolean) =>
  on ? [...(list || []).filter(x => x !== id), id] : (list || []).filter(x => x !== id);

/**
 * 설정 > 알림. 알림 항목이 많아 설정 첫 화면에서 분리하고 종류별로 나눔:
 * 전체 → LMS → 마감 → 학교 일정 → 학교 게시판 → 백그라운드 확인 → 알림이 안 올 때
 */
export const NotificationSettingsView: React.FC<NotificationSettingsViewProps> = ({ config, onUpdate }) => {
  const release = isReleaseBuild();
  const [bgStatus, setBgStatus] = useState<BackgroundSyncStatus | null>(null);
  const refreshBgStatus = () => getBackgroundSyncStatus().then(setBgStatus);
  useEffect(() => {
    refreshBgStatus();
  }, [config.backgroundSyncEnabled, config.syncIntervalMinutes, config.pushNotificationsEnabled]);

  // 알림 점검 (앱에서만). 설정 화면에 다녀오면 다시 확인
  const [sysStatus, setSysStatus] = useState<SystemStatus | null>(null);
  const recheckTimer = useRef<ReturnType<typeof setInterval>>();
  useEffect(() => {
    const refresh = () => getSystemStatus().then(setSysStatus);
    refresh();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(recheckTimer.current);
    };
  }, []);
  // 배터리 최적화 허용 같은 확인 창은 앱 위에 겹쳐 떠서 화면 복귀 신호가 없음 → 누른 뒤 30초 동안 다시 확인
  const fixAndRecheck = (open: () => Promise<unknown>) => {
    open();
    clearInterval(recheckTimer.current);
    let n = 0;
    recheckTimer.current = setInterval(() => {
      getSystemStatus().then(setSysStatus);
      if (++n >= 20) clearInterval(recheckTimer.current);
    }, 1500);
  };

  const pushOn = config.pushNotificationsEnabled !== false;
  const bgOn = config.backgroundSyncEnabled !== false;
  const bgStatusText = !bgOn || !pushOn ? '꺼짐' : bgStatus?.lastStatus || '대기 중';

  return (
    <div className="space-y-2.5 pb-10">
      <div className={sectionClass}>
        <ToggleRow
          title="푸시 알림"
          description="휴대폰 상단바 알림 전체. 끄면 아래 알림이 모두 멈춰요"
          checked={pushOn}
          onChange={v => onUpdate({ pushNotificationsEnabled: v })}
        />
      </div>

      <SectionTitle>LMS</SectionTitle>
      <div className={sectionClass}>
        <ToggleRow
          title="새 과제·강의·퀴즈"
          description={release ? '새로 올라온 과제·온라인 강의·퀴즈' : '새로 올라온 과제·온라인 강의·퀴즈 (디스코드 웹훅에도 적용)'}
          checked={config.newAssignmentAlert !== false}
          onChange={v => onUpdate({ newAssignmentAlert: v })}
        />
        <ToggleRow
          title="새 공지"
          description={release ? '과목 공지와 LMS 전체 공지' : '과목 공지와 LMS 전체 공지 (디스코드 웹훅에도 적용)'}
          checked={config.newNoticeAlert !== false}
          onChange={v => onUpdate({ newNoticeAlert: v })}
        />
      </div>

      <SectionTitle>마감 알림</SectionTitle>
      <div className={sectionClass}>
        <ToggleRow
          title="하루 전"
          description="미제출 과제·퀴즈, 미수강 온라인 강의 마감 24시간 전 (켠 학교 일정은 마감 전날)"
          checked={config.ddayReminderEnabled !== false}
          onChange={v => onUpdate({ ddayReminderEnabled: v })}
          disabled={!pushOn}
        />
        <ToggleRow
          title="3시간 전"
          description="화면이 꺼져 있어도 울려요 (켠 학교 일정은 마감 당일)"
          checked={config.threeHourReminderEnabled !== false}
          onChange={v => onUpdate({ threeHourReminderEnabled: v })}
          disabled={!pushOn}
        />
      </div>

      {/* 학교 일정(학사일정·신청 기간) 열림·마감 알림: 카테고리별, 기본 모두 꺼짐. 일정 상세에서 하나씩도 켜고 끔 */}
      <SectionTitle>학교 일정</SectionTitle>
      <div className={sectionClass}>
        {SCHEDULE_CATEGORIES.map(c => (
          <ToggleRow
            key={c.id}
            title={c.label}
            description={`${c.example} 신청 기간이 열릴 때와 마감 전`}
            checked={(config.scheduleAlertCategories || []).includes(c.id)}
            onChange={v => onUpdate({ scheduleAlertCategories: toggleId(config.scheduleAlertCategories, c.id, v) })}
            disabled={!pushOn}
          />
        ))}
      </div>

      {/* 학교 게시판 새 글: 게시판별, 기본 모두 꺼짐 (소식 > 학교 공지의 종과 같은 설정). 앱이 열려 동기화할 때 확인 */}
      <SectionTitle>학교 게시판 새 글</SectionTitle>
      <div className={sectionClass}>
        {HOMEPAGE_BOARDS.map(b => (
          <ToggleRow
            key={b.id}
            title={`${b.name} 게시판`}
            checked={(config.schoolBoardAlerts || []).includes(b.id)}
            onChange={v => onUpdate({ schoolBoardAlerts: toggleId(config.schoolBoardAlerts, b.id, v) })}
            disabled={!pushOn}
          />
        ))}
        <p className="px-4 py-2.5 text-[11px] text-zinc-400 leading-relaxed">홈페이지 게시판은 앱을 열어 동기화할 때 확인해요.</p>
      </div>

      <SectionTitle>백그라운드 확인</SectionTitle>
      <div className={sectionClass}>
        <ToggleRow
          title="앱이 꺼져 있을 때도 확인"
          description="새 과제·강의·퀴즈와 과목 공지를 주기적으로 확인하고, 제출을 마친 과제의 마감 알림은 지워요"
          checked={bgOn}
          onChange={v => onUpdate({ backgroundSyncEnabled: v })}
          disabled={!pushOn}
        />
        <div className={`flex items-center justify-between gap-3 px-4 py-3 ${!bgOn || !pushOn ? 'opacity-50' : ''}`}>
          <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">확인 주기</span>
          <select
            value={config.syncIntervalMinutes || 30}
            onChange={e => onUpdate({ syncIntervalMinutes: Number(e.target.value) })}
            disabled={!bgOn || !pushOn}
            className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white font-medium"
          >
            {isDebugBuild() && <option value={1}>1분 (디버그 테스트)</option>}
            <option value={15}>15분</option>
            <option value={30}>30분</option>
            <option value={60}>1시간</option>
            <option value={120}>2시간</option>
          </select>
        </div>
        <div className="px-4 py-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500 flex items-center gap-1">
              최근 상태
              <button onClick={refreshBgStatus} className="p-0.5 text-zinc-400" aria-label="상태 새로고침">
                <RefreshCw className="w-3 h-3" />
              </button>
            </span>
            <span className="font-bold text-zinc-700 dark:text-zinc-300">{bgStatusText}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500">마지막 실행</span>
            <span className="text-zinc-600 dark:text-zinc-400 font-mono text-[11px]">{bgStatus?.lastSyncTime || '-'}</span>
          </div>
          <p className="text-[11px] text-zinc-400 leading-relaxed pt-1">
            PC에서 LMS를 쓰는 중에 로그아웃되지 않도록, 백그라운드에서는 세션이 만료되면 다시 로그인하지 않고 건너뜁니다.
          </p>
        </div>
      </div>

      {sysStatus && pushOn && (
        <>
          <SectionTitle>알림이 늦거나 안 올 때</SectionTitle>
          <div className={sectionClass}>
            <CheckRow
              title="알림 권한"
              ok={sysStatus.notificationsEnabled}
              okText="허용됨"
              badText="휴대폰 설정에서 이 앱의 알림이 꺼져 있어요"
              action="켜기"
              onFix={() => fixAndRecheck(openNotificationSettings)}
            />
            <CheckRow
              title="배터리 최적화 제외"
              ok={sysStatus.ignoringBatteryOptimizations}
              okText="제외됨: 앱이 꺼져 있어도 확인이 멈추지 않아요"
              badText={
                /samsung/i.test(sysStatus.manufacturer)
                  ? "절전 기능이 백그라운드 확인을 멈출 수 있어요. 삼성은 '잠자는 앱'에서도 빼 주세요"
                  : '절전 기능이 백그라운드 확인을 멈출 수 있어요'
              }
              action="제외하기"
              onFix={() => fixAndRecheck(openBatterySettings)}
            />
            <CheckRow
              title="정확한 시간에 알림"
              ok={sysStatus.exactAlarmsAllowed}
              okText="마감 알림이 제시간에 울려요"
              badText="마감 알림이 몇 분 늦을 수 있어요"
              action="허용하기"
              onFix={() => fixAndRecheck(openExactAlarmSettings)}
            />
          </div>
        </>
      )}
    </div>
  );
};
