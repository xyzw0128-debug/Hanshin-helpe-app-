import React, { useState } from 'react';
import { Eye, EyeOff, ChevronRight, LogOut, Check } from 'lucide-react';
import { applyThemeColor, loadThemeColor, saveThemeColor, THEME_COLORS } from '../utils/themeColor';
import { clearCustomGray } from '../utils/designLab';
import { StudentProfile, UserConfig } from '../types';
import { NotificationService, isValidDiscordWebhookUrl } from '../services/notifications';
import { isReleaseBuild } from '../services/buildPolicy';
import { NavRow, SectionTitle, ToggleRow, sectionClass, smallButtonClass } from './settingsUi';

interface SettingsViewProps {
  config: UserConfig;
  /** 토글·선택 항목은 바뀌는 즉시 저장 */
  onUpdate: (patch: Partial<UserConfig>) => Promise<void>;
  /** 아이디·비밀번호 변경은 LMS 로그인 확인 후 저장 (성공 여부 반환) */
  onChangeAccount: (userId: string, userPw: string) => Promise<boolean>;
  onOpenHomeEdit: () => void;
  /** 설정 > 알림 하위 화면 */
  onOpenNotifications: () => void;
  /** 계정·앱 정보 (예전 전체메뉴에 있던 것) */
  profile: StudentProfile;
  onOpenAppInfo: () => void;
  /** 디자인 실험 (개발용, 디버그 빌드에서만 메뉴 보임) */
  onOpenDesignLab: () => void;
  onLogout: () => void;
}

const inputClass =
  'w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none';

const SecretInput: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string }> = ({
  value,
  onChange,
  placeholder,
}) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative flex-1">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        className={`${inputClass} pr-9`}
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-zinc-400"
        aria-label={show ? '숨기기' : '보기'}
      >
        {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  config,
  onUpdate,
  onChangeAccount,
  onOpenHomeEdit,
  onOpenNotifications,
  profile,
  onOpenAppInfo,
  onOpenDesignLab,
  onLogout,
}) => {
  const release = isReleaseBuild();
  // 입력값(계정·키)은 저장 버튼을 눌러야 반영
  const [userId, setUserId] = useState(config.userId);
  const [userPw, setUserPw] = useState(config.userPw);
  const [accountBusy, setAccountBusy] = useState(false);
  const [geminiKey, setGeminiKey] = useState(config.geminiApiKey);
  const [webhookUrl, setWebhookUrl] = useState(config.discordWebhookUrl);
  const [webhookResult, setWebhookResult] = useState<string | null>(null);
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);

  const autoLoginOn = config.autoLogin !== false;
  const themeMode = config.themeMode || 'system';
  const [themeColor, setThemeColor] = useState(loadThemeColor);
  const pickThemeColor = (id: string) => {
    setThemeColor(id);
    saveThemeColor(id);
    clearCustomGray(); // 디자인 실험에서 덮어쓴 회색이 있으면 버리고 고른 테마 색으로
    applyThemeColor(id);
  };
  const accountChanged = userId.trim() !== config.userId || userPw !== config.userPw;

  const handleTestWebhook = async () => {
    const cleanUrl = (webhookUrl || '').trim();
    if (!isValidDiscordWebhookUrl(cleanUrl)) {
      setWebhookResult('올바른 디스코드 웹훅 주소(https://discord.com/api/webhooks/...)를 입력해주세요.');
      return;
    }
    setIsTestingWebhook(true);
    setWebhookResult(null);
    try {
      const ok = await NotificationService.sendDiscordWebhook(
        cleanUrl,
        '🧪 **[한신대 LMS]** 디스코드 웹훅 연결 테스트 성공! 정상적으로 알림을 수신할 수 있습니다.'
      );
      setWebhookResult(ok ? '테스트 메시지를 보냈습니다.' : '전송에 실패했습니다. 채널 권한 또는 URL을 확인해주세요.');
    } catch {
      setWebhookResult('네트워크 오류로 전송에 실패했습니다.');
    } finally {
      setIsTestingWebhook(false);
    }
  };

  return (
    <div className="space-y-2.5 pb-10">
      <div className={sectionClass}>
        <NavRow
          title="알림"
          description="LMS·마감·학교 일정·게시판 알림, 백그라운드 확인"
          value={config.pushNotificationsEnabled !== false ? '켜짐' : '꺼짐'}
          onClick={onOpenNotifications}
        />
      </div>

      <SectionTitle>화면</SectionTitle>
      <div className={sectionClass}>
        <button onClick={onOpenHomeEdit} className="w-full flex items-center justify-between px-4 py-3 text-left">
          <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">홈 화면 편집</span>
          <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600" />
        </button>
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">테마</span>
          <div className="flex p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg text-xs font-bold">
            {(
              [
                ['system', '시스템'],
                ['light', '라이트'],
                ['dark', '다크'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => onUpdate({ themeMode: mode })}
                className={`px-2.5 py-1 rounded-md ${
                  themeMode === mode ? 'bg-white dark:bg-zinc-700 text-hs-700 dark:text-hs-300 shadow-sm' : 'text-zinc-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">테마 색</div>
          <div className="flex justify-between mt-3">
            {THEME_COLORS.map(t => {
              const selected = themeColor === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => pickThemeColor(t.id)}
                  className="flex flex-col items-center gap-1.5 min-w-12"
                  aria-pressed={selected}
                >
                  <span
                    className={`relative w-11 h-11 rounded-full overflow-hidden flex ${
                      selected ? 'ring-2 ring-hs-700 dark:ring-hs-300 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900' : 'ring-1 ring-black/10 dark:ring-white/15'
                    }`}
                  >
                    {/* 밝은 배경 · 중간 글자 · 어두운 배경 단계를 한 원에 */}
                    <span className="flex-1" style={{ backgroundColor: t.colors['100'] }} />
                    <span className="flex-1" style={{ backgroundColor: t.colors['500'] }} />
                    <span className="flex-1" style={{ backgroundColor: t.colors['900'] }} />
                    {selected && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <Check className="w-5 h-5 text-white drop-shadow" />
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-xs ${selected ? 'font-bold text-hs-700 dark:text-hs-300' : 'font-medium text-zinc-500 dark:text-zinc-400'}`}
                  >
                    {t.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <ToggleRow
          title="학사 정보 가리기"
          description="학사 탭의 성적·학적·등록금 등을 눌러야 보이도록 (탭을 떠나면 다시 가림)"
          checked={config.hideGrades !== false}
          onChange={v => onUpdate({ hideGrades: v })}
        />
      </div>

      {/* 계정·연동 섹션은 디버그 빌드에서만 (배포 앱: 계정 변경은 로그아웃 후 다시 로그인, 외부 연동 없음) */}
      {!release && (
        <>
      <SectionTitle>계정</SectionTitle>
      <div className={sectionClass}>
        <div className="px-4 py-3 space-y-2">
          <input value={userId} onChange={e => setUserId(e.target.value)} placeholder="포털 아이디" className={inputClass} />
          <div className="flex gap-2">
            <SecretInput value={userPw} onChange={setUserPw} placeholder="비밀번호" />
            <button
              disabled={!accountChanged || accountBusy || !userId.trim() || !userPw}
              onClick={async () => {
                setAccountBusy(true);
                const ok = await onChangeAccount(userId.trim(), userPw);
                if (!ok) {
                  setUserId(config.userId);
                  setUserPw(config.userPw);
                }
                setAccountBusy(false);
              }}
              className={smallButtonClass}
            >
              {accountBusy ? '확인 중' : '변경'}
            </button>
          </div>
          <p className="text-[11px] text-zinc-400">변경 시 LMS 로그인으로 계정을 확인한 뒤 저장합니다.</p>
        </div>
        <ToggleRow
          title="자동 로그인"
          description="끄면 앱을 다시 열 때 비밀번호를 입력해야 합니다"
          checked={autoLoginOn}
          onChange={v => onUpdate({ autoLogin: v, ...(v ? { rememberId: true } : {}) })}
        />
        <ToggleRow
          title="아이디 저장"
          description={autoLoginOn ? '자동 로그인 사용 중에는 항상 저장됩니다' : undefined}
          checked={autoLoginOn || config.rememberId !== false}
          onChange={v => onUpdate({ rememberId: v })}
          disabled={autoLoginOn}
        />
        <ToggleRow
          title="PC 로그인 보호"
          description="다른 곳에서 LMS에 로그인한 것 같으면 다시 로그인하지 않고 자동 동기화를 멈춤"
          checked={config.protectPcSession !== false}
          onChange={v => onUpdate({ protectPcSession: v })}
        />
      </div>

      <SectionTitle>연동</SectionTitle>
      <div className={sectionClass}>
        <ToggleRow
          title="Gemini AI 공지 요약"
          description="공지 본문을 3줄로 요약 (공지 제목·본문이 Google Gemini로 전송됩니다)"
          checked={config.useGeminiSummary !== false}
          onChange={v => onUpdate({ useGeminiSummary: v })}
        />
        {config.useGeminiSummary !== false && (
          <div className="px-4 py-3 flex gap-2">
            <SecretInput value={geminiKey} onChange={setGeminiKey} placeholder="Gemini API 키 (비우면 기본 요약)" />
            <button
              disabled={geminiKey.trim() === (config.geminiApiKey || '')}
              onClick={() => onUpdate({ geminiApiKey: geminiKey.trim() })}
              className={smallButtonClass}
            >
              저장
            </button>
          </div>
        )}
        <div className="px-4 py-3 space-y-2">
          <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">디스코드 웹훅</div>
          <div className="flex gap-2">
            <SecretInput
              value={webhookUrl}
              onChange={v => {
                setWebhookUrl(v);
                setWebhookResult(null);
              }}
              placeholder="https://discord.com/api/webhooks/..."
            />
            <button
              disabled={webhookUrl.trim() === (config.discordWebhookUrl || '')}
              onClick={() => onUpdate({ discordWebhookUrl: webhookUrl.trim() })}
              className={smallButtonClass}
            >
              저장
            </button>
          </div>
          {webhookUrl.trim() && (
            <button
              onClick={handleTestWebhook}
              disabled={isTestingWebhook}
              className="text-xs font-bold text-hs-700 dark:text-hs-200 bg-hs-50 dark:bg-hs-900 px-3 py-1.5 rounded-lg disabled:opacity-50"
            >
              {isTestingWebhook ? '전송 중' : '연결 테스트'}
            </button>
          )}
          {webhookResult && <p className="text-xs text-zinc-600 dark:text-zinc-300">{webhookResult}</p>}
          <p className="text-[11px] text-zinc-400">웹훅 주소가 유출되면 다른 사람이 채널에 메시지를 올릴 수 있으니 주의하세요.</p>
        </div>
      </div>
        </>
      )}

      <SectionTitle>계정·앱</SectionTitle>
      <div className={sectionClass}>
        <div className="px-4 py-3">
          <div className="text-sm font-bold text-zinc-800 dark:text-zinc-100">{profile.name || '한신대학교 학생'}</div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            {[profile.dept, profile.gradeYear, profile.studentNo && `학번 ${profile.studentNo}`].filter(Boolean).join(' · ')}
          </div>
        </div>
        <button onClick={onOpenAppInfo} className="w-full flex items-center justify-between px-4 py-3 text-left">
          <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">앱 정보</span>
          <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600" />
        </button>
        {!release && (
          <button onClick={onOpenDesignLab} className="w-full flex items-center justify-between px-4 py-3 text-left">
            <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">디자인 실험 (개발용)</span>
            <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600" />
          </button>
        )}
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-1.5 px-4 py-3 text-left text-sm font-semibold text-red-600 dark:text-red-400"
        >
          <LogOut className="w-4 h-4" />
          로그아웃
        </button>
      </div>
    </div>
  );
};
