# 새 기능 조사 (2026-11-26)

LMS(`lms.hs.ac.kr`), 학교 홈페이지(`www.hs.ac.kr`), HSCTIS(`hsctis.hs.ac.kr`)에서 앱에 더 넣을 만한 기능을 찾은 기록. 코드는 바꾸지 않았다.
조사 방법: 로그인된 Chrome에서 읽기 전용으로 탐색(LMS·HSCTIS), 홈페이지는 curl. 신청·저장·제출 버튼은 누르지 않았다. "추정"은 직접 확인하지 못한 내용.

## 1. 추천 기능 (우선순위)

| # | 기능 | 출처 | 난이도 | 이유 |
|---|---|---|---|---|
| 1 | **학사일정 + 마감 알림** | 홈페이지 `yearSchdul` | 쉬움 | 로그인 불필요. 등록·수강신청·휴복학·다전공 신청·계절학기·졸업 기간이 모두 들어 있음. 기존 마감 알림·캘린더 추가에 바로 연결 |
| 2 | **LMS 출석 현황(주차별 출석·지각·결석)** | LMS 학습현황 | 보통 | 한 페이지로 전 과목. 결석 경고 알림 가능 |
| 3 | **학사·장학 공지 탭** | 홈페이지 게시판 274·275 | 쉬움 | 공개 HTML 표. 말머리(`[학적]`,`[수업]`)로 분류 가능 |
| 4 | **HSCTIS 신청·조회 기간 알림** | `/cs/init` `selectInitMenuDataSche` | 쉬움~보통 | 앱이 이미 보내는 요청. 휴학·복학·장학·졸업사정·강의평가 기간. 메뉴마다 1회 요청 |
| 5 | **과제·퀴즈·시험 점수 공개 알림** | LMS 수강생관리 | 보통 | 점수 칸이 "비공개"→숫자로 바뀌면 알림. 과목 수만큼 요청 |
| 6 | **졸업 요건 점검 강화** | 기존 성적·졸업진단 + 규정 데이터 | 보통 | 총학점·교양 상한·재수강 가능 과목·학사경고 위험·계절학기 누적 계산 |
| 7 | **등록금 납부 결과 / 장학 수혜 내역** | HSCTIS 1919 / 2066 | 쉬움 | 학기별 납부액·장학금 |
| 8 | **학적 요약 / 채플 좌석** | HSCTIS 1508 / 1474 | 쉬움 | 학적상태·이수학기·변동 이력, 채플 좌석·요일 |
| 9 | **새 쪽지 알림** | LMS 쪽지함 | 쉬움(목록) | 교수가 채점 안내를 쪽지로 보냄. 상세는 읽음 처리 우려 |
| 10 | 교내 전화번호부 | 홈페이지 4986·4987 | 쉬움 | 정적 표 하나 |

넣기 어렵거나 가치가 낮은 것: 식단(게시글 속 JPEG 이미지), 셔틀버스(페이지 없음), LMS 캘린더 JSON(온라인 강의뿐이라 todo와 겹침), 비교과 마일리지(별도 시스템 result.hs.ac.kr).

## 2. 사이트별 상세

### 2.1 홈페이지 www.hs.ac.kr (모두 로그인 불필요, 서버 렌더링 HTML)

**학사일정** — 페이지 `/kor/4837/subview.do`
- `POST /schdulmanage/kor/101/yearSchdul` 본문 `kind=N&year=2026` (`kind=preYear|nextYear`로 앞뒤 해). 응답은 HTML 조각.
- 구조: `<dt><span>MM-DD (요일) ~ MM-DD (요일)</span></dt><dd><a onclick="set_layer('3198','kor','101')">제목</a></dd>` — 날짜에 연도가 없어 요청 year를 붙여야 함.
- 확인: 2022년 50건, 2026년 58건, 2027년 11건(일부만 등록됨). iCal 없음. 엑셀 `/schdulmanage/kor/101/schdulExcel.do?year=`.

**공지 게시판** — 목록 `/bbs/kor/{id}/artclList.do?page=N` (약 25행/쪽), 글 `/bbs/kor/{id}/{artclNo}/artclView.do`, 첨부 `/bbs/kor/{id}/{fileNo}/download.do`
- id: 공지 24, 행사 273, 학사 274, 장학/사회봉사 275, 취업 276, 뉴스 277, 언론 278, 식단 1463. 직접 받아 본 것은 274·1463(나머지는 같은 구조로 추정).
- 고정 공지는 `class="_artclNotice"`로 매 쪽 반복. RSS 없음. 검색 `srchColumn`,`srchWrd`.

**규정·안내 페이지** — `/kor/{N}/subview.do`, 본문 `<article id="_contentBuilder">`
- 4935 졸업, 4925 복수전공, 4926 융합전공, 4927 부전공, 4924 전과, 4915 재수강, 4920 학사경고, 4921 계절학기, 4929 휴학, 4930 복학, 4937 조기졸업, 4938 비교과(졸업인증), 4939 졸업연기, 4946 장학제도.
- 졸업학점 PDF: `/sites/kor/files/graduateCredit(졸업학점2023~2025학번).pdf` 외 학번 구간별. 한/글 PDF라 텍스트는 뽑히나 표가 깨짐.
- 규정집(공개): `rule.hs.ac.kr/lmxsrv/` — 목차 JSON `law/lawTreeNodes.do`, 본문은 `lawDetail_areaC.do?SEQ=17…`에서 현재 `SEQ_HISTORY`를 얻은 뒤 `lawFullContent.do`(쿠키·Referer 필요). 16=학칙, 17=학사에 관한 내규.
- robots.txt: `User-agent: *`는 제한 없음, ClaudeBot·CCBot 등은 `Disallow: /`. 사용자 기기에서 가끔 요청하는 앱 방식은 문제없어 보이나, 서버에서 대량 수집은 피할 것.

### 2.2 LMS lms.hs.ac.kr

- 메뉴 페이지는 GET 대신 **POST `mnid=...`**(form-urlencoded)로 열어야 함. GET은 메인으로 되돌아가기도 함.
- 강의실 메뉴는 먼저 `doViewClassRoom.dunet`(course_id, class_no)로 세션을 잡고 POST.

| 기능 | 경로 | mnid | 형식 / 주요 열 |
|---|---|---|---|
| 학습현황 | `/lms/learningStatus/doListView.dunet` | 201908800479 | HTML 표 3개: ①주차별 출석(`table.mini_table` td 클래스 `status_attendance`/`status_lateness`/`status_absence`/`status_ing`) ②과목별 과제·토론·팀플·시험 제출 수 ③활동 기록(기간/구분/강의명/활동명/완료여부) |
| 캘린더 | `/lms/myLecture/doCalendarListView.dunet` (`role_no=5`) | 201906928794 | JSON `calendarList[]`(course_id, title, start_dt, end_dt, term_year, term_cd, module_type). 전부 `LV`(온라인 강의), 지난 학기 섞임 |
| 수강생관리 | `/lms/class/studyCondition/doStudyListView.dunet` | 201401448978 | 출석 요약 + "구분/제목/기간/상태/배점/점수"(점수: 숫자·비공개·기간공개·-) |
| 출석 로그 | `/lms/class/studentManage/doListCourseStudentAttendLog.dunet` | – | JSON (weekseq_no, student_user_no) |
| 과제제출 | `/lms/class/report/stud/doListView.dunet` | 201008840336 | 제출기한/제출여부/취득점수/만점 |
| 시험/퀴즈 | `/lms/class/exam/apply/doListView.dunet` | 201103822144 | 응시기간/응시/배점/채점여부 |
| 성적조회 | `/lms/class/courseScoreView/doListView.dunet` | 201008550229 | 성적 공시 전이라 구조 미확인 |
| 질문답변 / 자유게시판 | `/lms/class/boardItem/doListView.dunet` board_no 5 / 20 | 201008604579 / 201011533259 | 기존 게시판 파서 재사용 가능 |
| 토론 / 팀프로젝트 / 설문 | `discuss/stud`, `teamproject/stud`, `survey/apply` | – / 201008646182 / 201008327957 | 구조만 확인, 데이터 없음 |
| 쪽지함 | `/lms/message/doPopMessage.dunet` | – | 제목/발신인/발송일/수신확인. 상세 `messageViewPop.dunet`은 읽음 처리될 수 있어(추정) 열지 않음 |

### 2.3 HSCTIS hsctis.hs.ac.kr

- 메뉴 148개는 `nexacro.getApplication().gds_menu`(MENU_CD, MENU_NM, UP_MENU_CD, MENU_URL)에서 한 번에 읽힘. `app.openMenu(menuCd)`로 트리를 펼치지 않고 화면을 열 수 있음.
- 요청 본문은 지금 앱과 같은 형식(`TRANS_INFO`, `SYSTEM_MENU_CD`, `crypto_*`). sqlId는 `kr.co.codefarm.svcm.<모듈>.<화면>.<id>`. **응답이 XML(`<Dataset id=…>`)로 온 화면이 있었음** — 앱 파서가 처리하는지 구현 시 확인.
- **학사일정 메뉴는 없음.** 대신 `/cs/init`의 `selectInitMenuDataSche` 응답(`_dsInitDataSche`: YEAR, SMST, FRDT_STR, TODT_STR, SCHE_GBNM, SCHE_YN)이 메뉴별 기간을 줌. 상시 메뉴는 1000-01-01~9999-12-31.

| 메뉴 | 서비스 | id/recvDataset | 입력 변수 | 응답 열(값 생략) |
|---|---|---|---|---|
| 1508 학적조회 | `/us/us99_0299001` | select/ds_scrgBass, selectMajr/ds_stdMajr, selectChg/ds_scrgChg | 없음(세션) | SCRG_ST_GBNM, GRADE_GBCD, COPL_SMST_CNT, ENTSCH_DT … / MAJR_GBNM, SBJT_NM / SRCH_GBNM, SRCH_DT, LVAS_STRT/END_YEAR … (개인정보 열 많음, 필요한 열만 저장) |
| 1919 등록금납부결과 | `/ur/ur61_0261002` | select_dt/ds_dtYn, select/ds_pmnt | crypto_STD_NO 등 | REGI_YEAR, REGI_SMST_GBCD, SUM_TUTF, SUM_SCHLSHIP_AMT, PMNT_AMT … |
| 2066 장학수혜내역 | `/ue/ue61_0261006` | select/ds_eflnPaym | crypto_EFLN_YEAR, SMST_GBCD … | EFLN_YEAR, EFLN_NM, TOTAL_PAYM_AMT, PAYM_DT |
| 1474 채플좌석 | `/ul/ul72_0272013` | selectAtnlc/ds_chapel, select/ds_chapelSeatAsig | crypto_SHYR, SMST_GBCD | SEAT_NM, FLOOR, LESS_DYWEK_GBNM … |
| 1466 공결내역 | `/ul/ul72_0272005` | select/ds_main | crypto_SHYR, SMST_GBCD, STD_NO … | FRDT, TODT, EMPA_RSN_GBNM (이번 학기 0행) |
| 1510 휴학결과 | `/us/us99_0299006` | select/ds_srchRqst | crypto_SRCH_GBCD, STND_YEAR | RQST_DT, SRCH_DETL_GBNM, PROC_STATE_GBNM |
| 1516 / 1531 생활관 | `/uu/uu99_0299003` / `0299007` | – | crypto_STD_NO 등 | 상벌점·입사결과(기숙사생만) |
| 1990 졸업사정결과 | `ug99_0299006` | – | – | 기간(2027-02-03~02-28) 밖이라 미확인 |

메뉴 그룹 요약: 수업(강의평가·공결·채플·개설강의), 성적(이의신청·영어인증·TOPIK), 학적(휴복학·복수/부/마이크로/특화전공·전과·자퇴), 학생(생활관·예비군), 시설(시설·주차), 등록(납부·고지서·분납), 졸업(조기졸업·연기·사정결과), 장학(교내·근로·수혜내역), 취업지원, 학생역량강화, 마일리지.

## 3. 공통 학사 규칙 (홈페이지·졸업학점 PDF 기준, 2026-11 조회)

규정집 조문과 대조하지 않았다. 앱에 넣으면 "학교 안내 기준, 최종 확인은 교무팀" 문구를 함께 표시.

**졸업 요건** (P4935, 졸업학점 PDF)
| 학번 | 총 학점 | 교양 | 제2전공(복수) |
|---|---|---|---|
| ~2014 | 140 | 35~45 | 36 |
| 2015~2016 | 130 | 35~45 | 36 |
| 2017~2022 | 130 | 35~49 | 36 |
| 2023~ | 130 | 35~45 | 36 (제1전공 33 또는 39, 표가 깨져 미확정) |
- 아노덴인재대학 120학점. 8학기 이상 등록(조기졸업 예외). 교양 상한 초과분은 졸업학점 불인정, 자격증 과목(학수번호 KJ·KS)은 교양에서 제외.
- 단일전공 학점은 학과별(2019~2022: 45~72, 2023~: 전공+계열공통 = 54/57/60 등).
- 교양필수: 채플 4과목(신학대 8, 편입 절반), 성서·기독교 관련 각 1, 대학/사회생활길잡이(2011~), 진로와상담 4(2016~), 글쓰기의기초·컴퓨팅사고와SW코딩·Essential English(2023~).
- 비교과 졸업인증: 마일리지 300점(2020학번~). 2017~2019학번은 비교과 이수 3학기 또는 300점. 편입·아노덴 등 예외. 영어 졸업인증 기준은 못 찾음.

**다전공·전과**
- 복수전공: 2학기 이상 이수, 매 학기 신청기간, 제2전공 36학점·전공필수, 포기는 인터넷 신청(부전공 전환 가능). 등록금은 많은 쪽.
- 융합전공: 복수전공 신청기간에 신청, 제1전공 불가, 36학점.
- 부전공: 타 학과 전공 21학점 이상.
- 전과: 2학기 이수 후 1회, 평점 2.5 이상 또는 전입학과 전공 2과목 이수.

**핵심 수치**
- 재수강: C+ 이하만, 최고 A0, 동일과목 2회까지(필수 예외).
- 학사경고: 학기 평점 1.50 미만, 연속 3회 제적.
- 계절학기: 학기당 6학점, 누적 21학점(아노덴 9학점·무제한), 3학기 이상 재학생.
- 조기졸업: 6~7학기, 평점 4.2 이상(2015 이전 입학 4.0).
- 휴학: 일반휴학 통산 6학기(편입 3), 1학년 1학기 일반휴학 불가, 신청은 수업일수 1/4선 이내. 창업·임신출산육아·군휴학은 합산 제외.

**앱에서 자동 점검 가능한 것** (기존 성적 um72_0272005 + 졸업진단 um72_0272004)
- 가능: 총 취득학점 대 졸업학점, 교양 학점과 상한 초과, 재수강 가능 과목(C+ 이하)·횟수, 평점 기반 학사경고 위험·전과 2.5·조기졸업 4.2, 계절학기 누적.
- 졸업진단 그대로 표시가 안전: 교양필수·전공필수 이수 현황.
- 불가/추가 데이터 필요: 학과별 전공학점(표 데이터 부담), 휴학 누적(학적조회 1508 필요), 비교과 마일리지(별도 시스템), 신청 기간(학사일정 필요).

## 4. 확인하지 못한 것
- 2023학번 이후 다전공 제1전공 33/39의 관계, 2016~2018·2022학번 표 세부.
- 학점포기 제도, 학기당 최대 수강학점, 복수전공 포기 기간 — 규정집(학사에 관한 내규) 확인 필요.
- 홈페이지 게시판 24·275~278 목록 형식(274와 같다고 추정).
- HSCTIS 여러 메뉴 기간을 한꺼번에 받는 방법: 페이지 안에서 세션 요청을 메뉴 코드만 바꿔 다시 보내려다 자동 모드 분류기에 막혀 진행하지 않음. 앱에서 구현해 확인 필요.
- HSCTIS 응답 XML 여부와 기존 SSV 파서 호환, 1491 영어인증결과(요청이 안 나감), 1523 복학결과.
- LMS 성적조회 표 구조(공시 전), 과제 채점 상세 `doMarkView.dunet`, 쪽지 상세의 읽음 처리 여부, 토론·팀프로젝트·설문이 todo 목록에 이미 들어오는지.

## 5. 통신 최적화 조사 (2차)

**세 사이트 공통: 서버가 gzip 압축을 하지 않는다.** `Accept-Encoding`을 보내도 압축 없이 오고, ETag·Last-Modified도 없다. 바이트는 **호출 횟수와 어떤 페이지를 고르느냐**로만 줄일 수 있다. 변경 감지는 앱에서 해야 한다(본문 해시, 글 번호 비교).

### 5.1 홈페이지
| 데이터 | 추천 요청 | 크기 | 폴링 |
|---|---|---|---|
| 학사일정 | `POST /schdulmanage/kor/101/yearSchdul` `year=YYYY` (`kind` 생략 가능, GET도 됨) | 21KB/1년 | 하루 1회, 해시 비교. 11~12월엔 다음 해도 |
| 공지 목록 | `GET /bbs/kor/{id}/artclList.do?page=1&row=5` | 24KB | 고정 아닌 행의 최대 artclNo가 커지면 알림 |
| 기간 필터 | `&rgsBgndeStr=2026.11.15&rgsEnddeStr=2026.11.26` (점 형식만 됨) | ~18KB 이상 | 선택 |
| 여러 게시판 미리보기 | `GET /recentBbs/kor/169/view.do` (24·273·274·275·276 각 4건) | 28KB | 보조용. 최신 글이 빠진 사례 있음 |
| 본문 | `GET /bbs/kor/{id}/{no}/artclView.do` — **`layout=unknown`은 떼야 함**(붙이면 302로 전체 페이지) | 20KB | 열 때만 |
- 날짜 파싱: 종료 월이 시작 월보다 작으면 다음 해(`12-15 ~ 01-06`). 일정 분류 정보는 없음.
- 제외: monthSchdul(한 달 25KB), schdulExcel(진짜 xls가 아니라 이번 달 HTML), schdulPrint(38KB), 전체 페이지(209KB). 모바일 사이트 없음(UA 바꿔도 같음, m.hs.ac.kr 없음). JSON·RSS 없음.

### 5.2 HSCTIS
- **응답은 XML 고정**(`text/xml`, `<Dataset id=…>`), 요청은 SSV. 압축 없음. 앱 파서가 XML을 처리하는지 확인 필요.
- **메인 화면 `cs.main` 한 POST = 정리된 창**: ds_schedule(학사·신청 일정 388행: YEAR, SMST, SCHE_GBNM, FRDT, TODT, SCHE_MENU_CD …), ds_notice(포털 공지 9행), ds_todaySchedule. → 학사일정·HSCTIS 공지를 한 번에. 단 SCHE_MENU_CD가 메뉴 코드와 체계가 달라 메뉴별 기간(initSche)을 완전히 대신하지는 못함(추정).
- **`/cs/init/user` 한 번(로그인 시)**에 gds_sessionScope: 학년(GRADE_GBCD), 학적상태(SCRG_ST_NM), 이수학기(COPL_SMST_CNT), 소속·전공. → 학적 요약은 학적조회 화면 없이도 대부분 가능.
- **화면마다 보내는 `/cs/init` 2건은 생략 가능 (2026-11-26 시험으로 확인)**: 이 세션에서 한 번도 열지 않은 1483 성적조회(당해학기)에 `/cs/init` 없이 `POST /um/um72_0272001`(TRANS_INFO select/selectTot, SYSTEM_MENU_CD=1483, SYSTEM_CHECK_SCHE=N, crypto_SHYR/SMST_GBCD/STD_NO)를 1회 보냄 → ErrorCode 0, output1·output2 9행, 12.6KB. 시험은 브라우저 세션 1회·화면 1개 기준이며, 앱 세션에서도 같은지는 구현 후 확인.
- **다른 모듈끼리 TRANS_INFO 묶기는 하지 말 것**: sqlId가 URL에서 만들어지고, 오류 -7("올바르지 않은 접근")이면 로그아웃까지 감. 같은 서비스 안의 여러 id 묶기는 사이트도 함.
- 세션: 120분, `/session/check`는 미리 부를 필요 없음. 응답 ErrorCode(-8 로그인 필요, -4 SSO 로그아웃, -5 갱신)로 판단.
- 크기: init 1.8KB, initSche 2.7KB, 성적 4개 묶음 15.6KB.

### 5.3 LMS
- **doTodoList보다 가벼운 요약 창은 없음.** 전 과목 성적 페이지, JSON 목록 API, 안 읽은 쪽지 수 API 모두 없음(공식 앱도 웹뷰로 추정). JSON 변형(Accept, ajax=Y, .json)도 같은 HTML.
- HTML의 약 75%가 공백.

| 요청 | 크기 | 용도 |
|---|---|---|
| doTodoList proceedable | 78KB | 자주: 새 과제·강의·마감 |
| doTodoList complete / incomplete / all | 177 / 97 / 292KB | 가끔: 제출 완료·새 공지. complete+incomplete 대신 all 1회도 가능 |
| `/lms/class/survey/apply/doGetSurveyApplyCnt.dunet` | 348B JSON | 응답할 설문 수. 설문 알림을 가장 싸게(추정) |
| 학습현황 | 604KB | 드물게: 팀프로젝트 기간(todo에 없음), 출석, 과목별 집계. 점수 없음 |
| doListView(과목 목록) | 220KB | 과목별 `a.lect_alarm span.num` 숫자로 새 공지 과목만 골라 열기(추정) |
| 과목별 수강생관리 | 과목당 ~420KB | 점수. 사용자가 요청할 때만(9과목 ≈ 3.8MB) |
| 쪽지 목록 doPopMessage | 104KB | 안 읽은 수 API가 없어 목록 비교 |
| 캘린더 JSON | 105KB | 온라인 강의뿐 → 불필요 |
- 호출 금지: doReadMessage(읽음 처리), doAppAutoLogin·doAddUserAppToken 등 인증·쓰기 계열, 범용 쿼리 doSelect의 qkey 바꿔 넣기.

### 5.4 기능별 결론
| 기능 | 가장 가벼운 방법 |
|---|---|
| 학사일정 | 홈페이지 yearSchdul(21KB) 또는 HSCTIS cs.main(로그인 필요, 신청 일정 포함). 비로그인으로도 보이려면 홈페이지 |
| 신청·조회 기간 | cs.main ds_schedule 먼저 검토 → 부족하면 메뉴별 initSche |
| 학적 요약 | 로그인 때 받는 gds_sessionScope 재사용, 변동 이력만 1508 |
| 학사·장학 공지 | artclList row=5 게시판별 |
| 점수 공개 알림 | 과목당 420KB라 백그라운드 순회는 부적합 → 앱을 열 때·과목 선택 시만 |
| 설문 | doGetSurveyApplyCnt 348B |
| 쪽지 | 목록 104KB 비교, 하루 몇 회 |
