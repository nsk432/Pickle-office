# 우리 가족 현황판 🏡

가족이 폰과 거실 태블릿에서 함께 쓰는 **가족 현황판 + 스케줄·루틴 + 실시간 가족톡 + 여행 지도 + 학습 놀이** PWA입니다.
설치 없이 링크로 열고, 홈 화면에 추가하면 앱처럼 전체 화면으로 동작합니다.

## 바로 쓰기
1. 링크를 엽니다.
2. **새 보드 만들기**에서 가족 이름과 구성원(호칭·이모지·보호자/자녀)을 확인하고 만듭니다.
3. 만들어진 **가족 코드(6자리)** 와 **초대 링크**(`...?code=XXXXXX`)를 가족에게 보냅니다.
4. 각 기기에서 처음 한 번 **누구로 사용할지** 고르면, 그 기기의 상태 변경·채팅이 그 구성원 이름으로 남습니다.
   - 거실 태블릿처럼 여러 사람이 같이 보는 기기는 목록 맨 아래 **📺 거실 공용 보드**를 고르세요. 현황판에 가족 카드만 크게 뜨고, 그 기기 때문에 누구의 접속 표시(초록불)도 켜지지 않으며, 가족톡은 ‘거실 보드’ 이름으로 나갑니다.

## 기능
| 화면 | 내용 |
|---|---|
| 🏡 현황판 | 구성원별 현재 상태 원터치 변경, 귀가 예정 시간, 접속 표시, 오늘 픽업 담당, 오늘의 타임라인(6~24시), 오늘 챙길 일, **📢 가족 공지**(고정/최신 1~3건) |
| 🗓️ 일정 | 요일별 고정 일정(학원·수업, 준비물, 알림 켜기/끄기), 매일 루틴(날짜가 바뀌면 자동 리셋, 완료 시 칭찬 스탬프), **📢 가족 공지 전체 목록** |
| 💬 가족톡 | 앱 안 실시간 메시지, 빠른 버튼(“도착했어요!” 등), 탭 배지·새 메시지 알림 |
| 🗺️ 여행 | 고정 대한민국 일러스트 SVG 지도(시·도 경계, 제주·울릉도·독도)에 🚩 깃발(짧은 지역명+날짜), 여행 기간(시작일~종료일), 장소 검색/지도 클릭, 사진 확대 보기(라이트박스) |
| 🎲 놀이 | 구구단·사칙연산 / 지리·국기 / 영어 단어 퀴즈, 최고점·오늘 푼 횟수, 가족 랭킹 |
| ⚙️ 설정 | 가족 이름, 구성원 추가·수정·삭제, 이 기기 사용자 변경, 알림, 마스터 PIN, 초대 링크, 홈 화면 추가, 데이터 백업 |

- **알림**: 앱이 열려 있을 때 일정 시작 10분 전·정시에 브라우저 알림 + 화면 토스트 + 알림음(Web Audio, iOS 대응).
- **다크모드**: 밤 21:00~아침 07:00 자동. 상단 🌙 버튼으로 직접 전환.
- **거실 보드 모드**: 상단 📺 버튼 — 태블릿을 거실에 두고 크게 보는 모드.
- **📺 거실 공용 보드**: 설정 → 이 기기 사용자 변경에서 고르는 기기 전용 사용자. 고르면 큰 글씨 모드가 함께 켜지고(구성원으로 돌아오면 자동 해제), 접속 표시는 건드리지 않습니다.
- **📢 가족 공지**: 현황판 맨 위 카드에서 가족 모두가 바로 읽습니다. 모든 구성원(거실 보드 포함)이 제목·내용·관련 날짜(하루/기간)·📌 맨 위 고정으로 쓸 수 있고, `👀 읽었어요`로 누가 읽었는지(2/4 읽음) 표시됩니다. 지우기는 부모는 전부, 자녀·거실 보드는 자기가 쓴 것만 가능합니다. 공지가 없으면 `공지 쓰기` 한 줄 배너만 보입니다.
- **가족톡 설치 배너**: 가족톡 탭에서는 하단 `홈 화면에 앱으로 설치` 배너를 숨겨 입력창을 가리지 않습니다(다른 탭에서는 그대로).
- **오프라인**: 앱 껍데기는 서비스워커가 캐시. 학습 놀이는 인터넷 없이 동작.

## 무료로 오래 쓰는 구조 (Firebase Spark)
- **Realtime Database**만 사용하고 Storage는 쓰지 않습니다.
- 올리는 사진은 브라우저 `<canvas>`에서 **가로 최대 800px · JPEG 0.65**(보통 40~80KB)로 압축해 DB에 저장하고, 목록용 썸네일(360px)은 여행 기록에만 따로 담습니다.
- 무료 한도: 저장 1GB, 다운로드 10GB/월 → 사진 1만 장 이상도 무료 범위에서 운용 가능.
- 지도는 외부 타일 없이 앱에 들어 있는 SVG(시·도 경계)라 저장 용량·통신을 쓰지 않습니다.

## 데이터 구조 (`families/{가족코드}`)
```
meta            가족 이름, 생성일, 마스터 PIN 해시
members/{id}    {name, emoji, role(parent|child), color, order}
status/{id}     {state, eta, note, updatedAt, by}
pickup/{날짜}/{자녀id}   {by, time}
events/{id}     {memberId, title, days[0-6], start, end, place, supplies, notify}
routines/{id}   {memberId, title, emoji, order}
routineDone/{날짜}/{루틴id}  {by, at}   (날짜가 바뀌면 자동 초기화)
messages/{id}   {memberId, text, ts}
notices/{id}    {title, body, startDate, endDate, pinned, createdBy, createdAt, readBy{memberId: ts}}
trips/{id}      {title, date, place, memo, lat, lng, cover, photoCount}
photos/{여행id}/{사진id}   dataURL(JPEG)
scores/{id}/{game}  {best, plays, lastDate, todayPlays}
presence/{id}   {online, at}
```

## 보안 규칙
Firebase Console → Realtime Database → 규칙:
```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "families": { "$code": { ".read": true, ".write": true } }
  }
}
```
전체 가족 목록은 열람할 수 없고, 가족 코드를 아는 사람만 그 보드를 읽고 쓸 수 있습니다.
출시 단계에서는 Firebase Auth(익명/이메일) + 커스텀 클레임으로 `families/$code` 접근을 구성원에게만 허용하도록 강화할 수 있게 경로를 분리해 두었습니다.

## 파일 구조
```
index.html            앱 껍데기(6개 탭)
css/style.css         디자인 시스템(라이트/다크/보드 모드)
js/config.js          Firebase 설정 (여기만 바꾸면 다른 프로젝트로 이동)
js/db.js              Realtime Database 연결·경로 도우미
js/store.js           공용 상태·구독
js/app.js             온보딩·라우팅·알림·테마·PWA
js/views/*.js         현황판 / 일정 / 가족톡 / 여행 / 놀이 / 설정
js/korea-map.js       고정 대한민국 일러스트 지도(좌표 변환·주요 지역) / korea-map-paths.js 경계 데이터
js/games-data.js      학습 문제 데이터
sw.js                 서비스워커(앱 껍데기 캐시)
manifest.json         PWA 매니페스트
icons/                SVG·PNG·maskable 아이콘
```

## 앱스토어 출시로 확장하기
- UI와 데이터 접근이 `js/config.js`·`js/db.js`로 분리되어 있어 [Capacitor](https://capacitorjs.com)나 TWA(Trusted Web Activity)로 감싸면 그대로 앱이 됩니다.
- 그때는 Firebase Auth 로그인과 규칙 강화, 푸시(FCM) 추가를 권장합니다.

## 개발
정적 파일만으로 동작합니다. 로컬에서 보려면 아무 정적 서버나 사용하세요.
```bash
python3 -m http.server 8080
```
