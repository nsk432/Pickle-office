// 오늘의 루틴 — 일정 탭과 현황판(홈)이 같은 규칙으로 체크합니다.
// 체크 권한(본인 또는 보호자)과 '모두 마치면 칭찬 스티커 하루 1장'은 이 파일 하나만 고치면 됩니다.
import { toast, todayStr, beep, vibrate, confetti } from "./util.js";
import { mergePath, writePath, removePath, claimDaily } from "./db.js";
import { store } from "./store.js";

/* 다른 사람 루틴은 본인 또는 보호자만 체크할 수 있어요 (아이끼리 서로 체크 금지) */
export function canToggleRoutine(memberId) {
  return memberId === store.meId || store.isBoard() || store.roleOf(store.meId) === "parent";
}

/* 한 사람의 오늘 상태를 한 줄로 — 몇 개 남았는지, 오늘 스티커를 받았는지 */
export function routineHint(memberId, doneCount, total) {
  const gotToday = store.praiseOf(memberId).lastAutoDate === todayStr();
  if (gotToday) return `🌟 오늘의 루틴 완료 · 스티커 1장 받았어요`;
  if (!total) return "";
  if (doneCount >= total) return `모두 마쳤어요 · 스티커는 하루 1장`;
  return `${total - doneCount}개 더 하면 🌟 1장`;
}

export async function toggleRoutine(memberId, routineId, next) {
  if (!canToggleRoutine(memberId)) {
    return toast("본인 루틴만 체크할 수 있어요", { icon: "🔒", sub: "보호자는 가족 모두의 루틴을 체크할 수 있어요" });
  }
  const today = todayStr();
  try {
    if (next) {
      await writePath(store.code, `routineDone/${today}/${routineId}`, { by: store.meId, at: Date.now() });
      vibrate(15);
      // 오늘 등록된 루틴을 '모두' 마쳤을 때만 칭찬 스티커 1장 (하루 한 번)
      const list = store.routinesFor(memberId);
      const doneNow = list.filter((r) => (r.id === routineId ? true : store.isRoutineDone(r.id))).length;
      if (list.length && doneNow === list.length) {
        await grantRoutineSticker(memberId, today);
      } else if (list.length > 1) {
        toast(`오늘의 루틴 ${doneNow}/${list.length}`, {
          icon: "✅", ms: 2400,
          sub: `${list.length - doneNow}개 더 마치면 칭찬 스티커 1장`,
        });
      }
    } else {
      await removePath(store.code, `routineDone/${today}/${routineId}`);
    }
  } catch (e) {
    toast("저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
  }
}

/* 🌟 루틴을 모두 마쳤을 때 주는 스티커 — 하루 1장만.
   ⇒ 서버에 적힌 '마지막 자동 지급 날짜'(praise/{id}/lastAutoDate)를 트랜잭션으로 확인해,
     연타·체크 풀었다 다시 체크·여러 기기·루틴을 나중에 추가하는 경우에도 두 번 찍히지 않습니다. */
const granting = new Set();
async function grantRoutineSticker(memberId, today) {
  if (!store.isMemberId(memberId)) return;
  if (store.praiseOf(memberId).lastAutoDate === today) return; // 오늘 이미 받음
  if (granting.has(memberId)) return; // 같은 기기에서 연타
  granting.add(memberId);
  try {
    // 예전 방식(__reward_)으로 오늘 이미 받은 기록이 있으면 한 장을 더 주지 않고 날짜만 남깁니다
    if (store.routineDone?.[`__reward_${memberId}`]) {
      await mergePath(store.code, `praise/${memberId}`, { lastAutoDate: today });
      return;
    }
    const ok = await claimDaily(store.code, `praise/${memberId}`, today, { lastBy: store.meId || null });
    if (!ok) return; // 다른 기기에서 먼저 받았어요
    const st = store.praiseStats(memberId);
    const total = st.total + 1; // 저장된 값이 아직 도착하기 전일 수 있어 한 장 더해서 계산
    const plate = total % st.goal;
    const reward = store.praiseRewardFor(memberId);
    beep("win");
    confetti({ count: 30 });
    toast(`${store.nameOf(memberId)} 루틴 모두 완료! 칭찬 스티커 1장`, {
      icon: "🌟", ms: 5200,
      sub: plate === 0 ? `도장판 완성 · ${reward} 받았어요!` : `오늘 루틴을 모두 마쳐서 하루 1장 붙었어요 · ${st.goal - plate}개 더 모으면 ${reward}`,
    });
  } catch (e) {
    toast("칭찬 스티커를 붙이지 못했어요", { icon: "⚠️", sub: e?.message || "" });
  } finally {
    granting.delete(memberId);
  }
}
