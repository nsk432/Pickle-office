// Firebase 설정 (Firebase Console > 프로젝트 설정 > 내 앱)
// 이 값들은 웹에서 공개되어도 되는 식별자이며, 실제 접근 제어는 Realtime Database 보안 규칙이 담당합니다.
// 추후 Capacitor/TWA로 앱 패키징할 때 이 파일만 교체하면 됩니다.
export const firebaseConfig = {
  apiKey: "AIzaSyCLO5Obo1-f9eO3yy2We-JJwwoFf9mKEQs",
  authDomain: "woori-family-board.firebaseapp.com",
  databaseURL: "https://woori-family-board-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "woori-family-board",
  storageBucket: "woori-family-board.firebasestorage.app",
  messagingSenderId: "39274551200",
  appId: "1:39274551200:web:21810a95bb95113a9536c5"
};

export const APP_NAME = "우리 가족 현황판";
export const APP_VERSION = "1.5.11";
