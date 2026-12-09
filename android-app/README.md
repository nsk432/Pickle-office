# 우리 가족 — Android 앱 (WebView)

가족 현황판(`https://nsk432.github.io/Pickle-office/family-board/?code=CFM6LU`)을 Android 기기에
**단독 앱**으로 설치하기 위한 껍데기 앱입니다.

- Chrome/TWA가 아니라 **Android 시스템 WebView**를 앱 안에 직접 넣었습니다.
  → Family Link에서 이 앱(`우리 가족`) 하나만 "항상 허용"으로 풀 수 있습니다.
- 앱 이름: **우리 가족** · 패키지: `com.woori.familyboard`
- 권한: `INTERNET` + `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`
  (상단 날씨를 지금 있는 곳 기준으로 보여 주기 위한 위치 권한. 웹에서 위치를 요청할 때만 묻고,
  거부하면 날씨 영역이 숨겨지고 나머지는 그대로 동작합니다.)
- 가족보드(`nsk432.github.io/Pickle-office/family-board/`) 밖으로 나가는 이동(유튜브·네이버·구글 등)은
  차단하고 "가족보드 안에서만 볼 수 있어요" 안내만 띄웁니다.
- 키보드: `windowSoftInputMode=adjustResize` + IME 인셋만큼 WebView 아래쪽을 줄여, 가족톡에서 키보드가 올라와도 입력창이 가려지지 않습니다.
- 뒤로가기: 웹 히스토리가 있으면 뒤로, 첫 화면이면 앱을 끄지 않고 홈으로 물러납니다.
- 인터넷이 끊겼을 때는 "다시 시도" 화면이 뜹니다.

## 구조

```
android-app/
  settings.gradle, build.gradle, gradle.properties
  app/build.gradle                     AGP 8.5.2 / compileSdk 34 / minSdk 24 / targetSdk 34
  app/src/main/AndroidManifest.xml
  app/src/main/java/com/woori/familyboard/MainActivity.java
  app/src/main/res/layout/activity_main.xml
  app/src/main/res/values/{strings,colors,themes}.xml
  app/src/main/res/mipmap-*/ic_launcher*.png      (tools/make_launcher_icons.py 로 생성)
  tools/make_launcher_icons.py
```

## 빌드

로컬 JDK 17 + Android SDK(Gradle 8.7)로 빌드합니다. 시작 주소와 패키지 이름은 빌드할 때 고릅니다.

```bash
cd android-app
# 1) 우리 가족용 (가족 코드 CFM6LU 포함) — 기본값
../toolchain/gradle-8.7/bin/gradle assembleDebug        # 또는 ./gradlew
cp app/build/outputs/apk/debug/app-debug.apk ../../downloads/woori-family-board.apk

# 2) 공용 APK (가족 코드 없이 → 새 가족 만들기 / 초대 코드 입력부터)
gradle assembleDebug -PstartUrl="https://nsk432.github.io/Pickle-office/family-board/" -PappIdSuffix=.public
cp app/build/outputs/apk/debug/app-debug.apk ../../downloads/woori-family-board-public.apk
```

- `-PstartUrl=` 을 주지 않으면 `?code=CFM6LU`(우리 가족)로 빌드됩니다. 기본 코드는 그대로 안전합니다.
- `-PappIdSuffix=.public` 은 공용 앱을 우리 가족 앱과 **같이 설치**할 수 있게 패키지 이름을 나눕니다
  (`com.woori.familyboard.public`). 두 APK 모두 같은 debug 키로 서명되므로 기존 앱 위에 덮어 설치됩니다.
- 서명 확인: `apksigner verify --verbose --print-certs <apk>` → `Verifies` 가 나오면 정상.

GitHub Actions 워크플로우(`.github/workflows/build-family-board-apk.yml`)는 기본값(우리 가족용)만
빌드합니다.

아이콘을 바꾸려면 `family-board/icons/icon-512.png` 를 고친 뒤:

```bash
python3 tools/make_launcher_icons.py
```

## 설치

1. 폰에서 APK 파일을 열고 "알 수 없는 앱 설치" 허용.
2. Family Link(자녀 기기)에서 `우리 가족` 앱을 찾아 **항상 허용**으로 설정.

> debug 서명 APK라, 나중에 새로 빌드한 APK로 덮어 설치할 때는 서명이 달라
> "앱이 설치되지 않았습니다"가 뜰 수 있습니다. 그때는 기존 앱을 지우고 다시 설치하세요.
