아래 Android 앱의 **화면 구성(정보 구조)**을 처음부터 설계해서 Markdown 문서 하나로 써 줘.
색·폰트·스타일 같은 시각 디자인은 다루지 마. 기능을 어떤 화면에, 어떤 순서와 방식으로 넣고, 사용자가 어떻게 오가는지만 다룬다.

## 앱
- 이름: 한신대 LMS 알리미. 한신대학교 학생용 비공식 Android 앱.
- 학교 LMS와 종합정보시스템(HSCTIS)에 학교 계정으로 로그인해 데이터를 긁어 와서 보여 주고 알림을 보낸다. 학교 홈페이지(학사일정·게시판)는 로그인 없이 읽는다. 학교 서버 말고 별도 서버는 없고, 데이터는 기기 안에 저장된다.
- 사용자: 한신대 재학생. 주로 하는 일은 "마감 놓치지 않기", "오늘 수업 확인", "새 공지 확인".
- 기술: React 웹앱을 Capacitor로 감싼 Android 앱. 네이티브 쪽에 백그라운드 동기화(WorkManager), 정확한 시각 알람, 홈 화면 위젯이 있다. Android 뒤로가기 버튼을 지원해야 한다.

## 넣어야 할 기능 (전부 배치할 것)
**LMS 데이터**
- 수강 과목 목록 (과목명, 교수)
- 과제: 제목, 과목, 마감 일시, D-day·남은 시간, 제출 여부, 점수, 설명
- 퀴즈: 과제와 같은 형태
- 온라인 강의: 제목, 과목, 수강 기간, 진도율, 출석 인정 여부
- 공지: 과목별 공지, 긴급 여부, 작성자, 날짜, 본문, 첨부파일, 읽음/안 읽음, "모두 읽음"
- 공지 AI 요약 (사용자가 넣은 Gemini API 키 사용, 없으면 간단한 자체 요약)
- 자료실: 과목별 자료, 게시 기한
- 과목별로 걸러 보기, 검색
- 마감을 휴대폰 캘린더에 추가

**학사 데이터 (HSCTIS)**
- 시간표 (요일·시간·강의실·교수, 시간 미지정 과목 포함)
- 성적: 학기별 과목 성적, 학기 평점, 누적 평점·백분위. 남이 볼 때를 위해 "성적 가리기"
- 졸업 학점 진단: 전체·전공·교양·계열공통 학점 달성률, 교양 인정 상한, 필수 요건(채플·글쓰기 등) 이수 여부, 졸업 기준 안내문

**캠퍼스 바로가기**
- 학교 다른 앱 실행: 대면 전자출결, 수강신청, 도서관 회원증
- 웹사이트 열기: LMS, 종합정보시스템, 중앙도서관

**알림·동기화**
- 새 과제·강의·퀴즈 알림, 새 공지 알림 (각각 켜고 끄기)
- 마감 하루 전·3시간 전 알림 (각각 켜고 끄기)
- 앱이 꺼져 있어도 주기적으로 확인 (백그라운드 동기화)
- 알림을 누르면 해당 항목을 바로 열기
- 홈 화면 위젯: 마감 임박 목록
- 당겨서 새로고침, 마지막 동기화 시각
- 정상 동작에 필요한 권한·설정: 알림 권한, 정확한 알람 권한, 배터리 최적화 제외

**학적·학사 점검 (HSCTIS, 학사 데이터와 함께 받음)**
- 학적 요약: 학적 상태(재학·휴학 등), 학년, 이수 학기 수, 학과·전공, 입학 구분(신입·편입)
- 휴학·복학 신청 처리 상태 (신청일, 휴학 구분, 처리 상태, 불가 사유, 복학 예정 학기)
- 학적 변동 이력, 일반휴학 누적 학기 (학칙상 통산 6학기, 편입생 3학기까지)
- 다전공(복수·융합·부전공) 신청·이수 현황 (전공 구분, 학과, 이수 확정 여부, 적용 교과과정)
- 학번별 학사 규정 안내 (복수·융합·부전공 학점 기준과 신청 조건, 졸업 요건, 재수강·학사경고 규정 등)
- 성적 기반 점검: 재수강 가능 과목(최근 성적 C+ 이하, 남은 재수강 횟수), 학사경고 여부와 위험(학기 평점 기준, 연속 경고 시 제적), 전과 가능 평점, 계절학기 수강 한도
- 졸업 요건 점검: 영역별 남은 학점, 필수 과목이 이 학생에게 해당하는지와 더 들어야 할 과목 수, 비교과 졸업인증(이수 학기·마일리지 점수), 남은 학기
- 채플 좌석: 이번 학기 채플 수강 여부, 좌석 번호·층·요일·시간
- 등록금 납부 결과 (학기별 수업료·회비·장학 감면·납부액, 조회 기간에만 볼 수 있음)
- 장학금 수혜 내역 (학기, 장학명, 금액, 지급일)

**학교 일정·홈페이지**
- 학교 학사일정 (홈페이지, 로그인 불필요): 등록·수강신청·휴복학 신청·다전공 신청·계절학기·졸업 기간 등. 마감 알림 가능
- 홈페이지 게시판 공지: 일반·행사·학사·장학·취업 게시판. 게시판별 새 글 알림 (과목 공지인 LMS 공지와는 별개)
- 종합정보 신청·조회 기간: 휴학 신청, 복수전공 신청, 장학 신청, 성적 조회 등 메뉴가 열리는 기간. 신청이 열릴 때 알림, 마감 전 알림

**계정·앱**
- 첫 실행 로그인 (학교 SSO 계정), 자동 로그인, 아이디 저장, 로그아웃
- PC 로그인 보호: 다른 곳에서 같은 계정으로 로그인한 것 같으면 자동 동기화를 멈춤
- 테마(시스템·라이트·다크), Gemini API 키 입력
- 앱 정보, 새 버전 확인 (Play 스토어가 아니라 GitHub에서 APK로 배포), 오픈소스 라이선스

## 데이터 모델 (참고)
```ts
interface Course { course_id: string; class_no: string; course_nm: string; prof_nm?: string; alarm_count?: number; }
interface AssignmentItem { id: string; courseId: string; courseNm: string; title: string; deadlineStr: string; deadlineDate: string | null;
  statusInfo: string; isSubmitted: boolean; ddayBadgeText: string; badgeType: 'urgent' | 'warning' | 'done' | 'normal';
  timeLeftText: string; scoreText: string; description: string; }           // 퀴즈도 같은 형태
interface LectureItem { id: string; courseId: string; courseNm: string; title: string; periodStr: string; statusInfo: string;
  isAttended: boolean; timeStr: string; progressPercent: number; }
interface NoticeItem { id: string; courseId: string; courseNm: string; title: string; author: string; dateStr: string;
  isUrgent: boolean; summaryLines: string[]; fullBody: string; attachments: string[]; }
interface MaterialItem { id: string; courseId: string; courseNm: string; title: string; dateStr: string; }
interface StudentProfile { name: string; studentNo: string; dept: string; gradeYear?: string; }
interface GradeSubject { subjCode: string; subjNm: string; compDiv: string; credits: number; grade: string; gpaPoint?: number;
  retake?: boolean; parenthesizedCredit?: boolean; }
interface SemesterGrade { year: string; semester: string; appliedCredits: number; acquiredCredits: number; semesterGpa: number;
  percentile?: number; subjects: GradeSubject[]; }
interface GradeSummary { totalAppliedCredits: number; totalAcquiredCredits: number; totalGpa: number; totalPercentile?: number;
  semesters: SemesterGrade[]; }
interface TimetableItem { id: string; dayOfWeek: number; dayName: string; startTime: string; endTime: string; timeStr: string;
  subjectNm: string; profNm: string; classroom: string; unscheduled?: boolean; }
interface GraduationRequiredCourse { name: string; category: string; completedCount: number | null; earned: string; unit: string; note: string; }
interface GraduationDiagnosis { totalRequiredCredits: number; totalAcquiredCredits: number; majorRequiredCredits: number;
  majorAcquiredCredits: number; generalRequiredCredits: number; generalAcquiredCredits: number; otherAcquiredCredits: number;
  status: 'in_progress' | 'satisfied' | 'insufficient'; completionPercent: number; generalMaxCredits?: number;
  commonRequiredCredits?: number; commonAcquiredCredits?: number; ruleText?: string; multiMajorText?: string;
  requiredCourses?: GraduationRequiredCourse[]; }
```
```ts
// 새로 추가된 데이터
interface StudentRecord { status: string; grade: string; completedSemesters: number; dept: string; major: string; admissionType: string; }
interface LeaveRequest { kind: 'leave' | 'return'; year: string; semester: string; requestDate: string; type: string;
  returnYear: string; returnSemester: string; state: string; rejectReason: string; }
interface RecordChange { date: string; type: string; detail: string; leaveStart: string; leaveEnd: string; leaveSemesters: number; plannedReturn: string; }
interface MajorRequest { type: string; dept: string; requested: boolean; confirmed: boolean; confirmedDate: string; curriculumYear: string; cancelled: boolean; }
interface RetakeCandidate { subjNm: string; compDiv: string; credits: number; grade: string; term: string; timesTaken: number; retakesLeft: number | null; }
interface RequiredCourseStatus { name: string; category: string; applies: boolean | null; requiredCount: number; completedCount: number | null; remaining: number | null; note: string; }
interface ExtraCurricularStatus { applies: boolean | null; semesters: number | null; points: number | null; met: boolean | null; pointsLeft: number | null; }
interface ChapelInfo { year: string; semester: string; enrolled: boolean;
  seats: { seatName: string; floor: string; courseName: string; dayOfWeek: string; timeLabel: string; note: string }[]; }
interface TuitionPayment { year: string; semester: string; paidDate: string; tuition: number; deptFee: number; studentUnionFee: number;
  innerScholarship: number; outerScholarship: number; paid: number; }
interface TuitionInfo { available: boolean; payments: TuitionPayment[]; }   // available=false: 조회 기간 아님
interface ScholarshipPayment { year: string; semester: string; name: string; amount: number; paidDate: string; note: string; }
interface AcademicEvent { id: string; title: string; startDate: string; endDate: string; }          // 홈페이지 학사일정
interface HomepageNotice { boardId: string; title: string; author: string; dateStr: string; pinned: boolean; url: string; } // 게시판: 일반·행사·학사·장학·취업
interface ApplicationPeriod { id: string; name: string; group: string; year: string; semester: string; startDate: string; endDate: string; always: boolean; }
// SemesterGrade에 추가: adjustedGpa?: number (재수강 제외 평점), academicWarning?: boolean (학사경고 여부)
```
LMS 데이터와 학사 데이터는 따로 받아 온다. 학사 쪽(학적·점검·등록금·장학 포함)은 느리고(수 초) 자주 바뀌지 않는다. 홈페이지 학사일정은 하루 한 번, 게시판은 두 시간마다 확인한다. 학교 세션은 PC 로그인 등으로 자주 끊긴다.
학적·성적·등록금·장학은 민감한 정보다.

## 문서에 꼭 들어갈 것 (이 순서, 이 제목으로)
1. **설계 원칙**: 무엇을 가장 앞에 두는지와 그 이유 (3~6개)
2. **내비게이션 구조**: 하단 탭 등 최상위 구조와 전체 화면 트리
3. **화면별 구성**: 화면마다 들어가는 요소를 위에서 아래 순서로, 누르면 무슨 일이 일어나는지
4. **기능 배치표**: 위 "넣어야 할 기능"의 모든 항목을 표로 → | 기능 | 위치(화면 경로) | 앱 첫 화면에서 몇 번 눌러야 닿는지 |
5. **시나리오별 흐름**: 아래 12개 각각 단계별로, 누르는 횟수 포함
   1. 앱을 열어 가장 급한 마감 확인
   2. 특정 과목의 새 공지를 찾아 읽기
   3. 오늘 다음 수업의 강의실 확인
   4. "새 과제" 푸시 알림을 눌러 그 과제 보기
   5. 졸업까지 부족한 학점·요건 확인
   6. 마감 3시간 전 알림만 끄기
   7. 강의실 앞에서 전자출결 앱 빨리 열기
   8. 처음 설치 후 로그인부터 알림이 제대로 오게 설정하기까지
   9. 복수전공을 하고 싶을 때: 신청 조건·기간 확인하고, 이미 신청했다면 이수 현황 보기
   10. 이번 학기 학사경고 위험이 있는지, 재수강할 만한 과목이 뭔지 확인
   11. "장학 게시판 새 글" 알림을 눌러 그 공지 보기
   12. 휴학을 고민할 때: 남은 휴학 가능 학기, 휴학 신청 기간, 내 휴학 신청 처리 상태 확인
6. **상태 처리**: 첫 로딩, 동기화 중, 동기화 실패, 학교 세션 만료, 오프라인, 데이터 없음(방학 등)을 각 화면에서 어떻게 보여 주는지
7. **알림·위젯과 앱의 연결**: 각 알림·위젯을 눌렀을 때 어느 화면으로 가는지, 뒤로가기를 누르면 어디로 돌아가는지
8. **버린 대안**: 고려했다가 버린 구성 2~3개와 그 이유

설명은 간결하게, 표와 목록 위주로.
