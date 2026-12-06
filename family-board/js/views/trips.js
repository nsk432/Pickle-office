// 여행 지도 & 추억 앨범 — 고정 대한민국 일러스트 지도 + 기간(시작일~종료일) + 사진 확대 보기
import {
  $, el, toast, openModal, confirmDialog, todayStr, compressImage, randomId, openLightbox,
  dateRangeText, flagDateText, nightsText, tripStart,
} from "../util.js";
import { mergePath, writePath, removePath, listen, readPath } from "../db.js";
import { store } from "../store.js";
import { PLACE_GROUPS, llToXY, xyToLL, inKorea, pctOf, regionName, svgMarkup, MAP } from "../korea-map.js";

let root = null;

export function mount(container) {
  root = container;
  container.innerHTML = `
    <section class="trips-wrap">
      <div class="card" style="padding:8px 8px 2px">
        <div class="kr-map" id="kr-map" style="aspect-ratio:${MAP.w} / ${MAP.h}">
          ${svgMarkup()}
          <div class="kr-flags" id="kr-flags"></div>
        </div>
        <div class="kr-outside hidden" id="kr-outside"></div>
      </div>
      <div class="card">
        <div class="card-h">
          <h3>🧳 다녀온 곳</h3>
          <span class="spacer"></span>
          <button class="btn sm ghost" id="t-add">+ 여행지</button>
        </div>
        <div id="t-list"></div>
      </div>
      <p class="hint center" style="margin:0 10px 10px">깃발을 누르면 추억이 열리고, 사진은 눌러서 크게 볼 수 있어요.</p>
    </section>`;
  $("#t-add", root).addEventListener("click", () => tripForm());
  update();
}

export function onShow() { update(); }
export function unmount() {}

export function update() {
  if (!root || !root.isConnected) return;
  renderFlags();
  renderList();
}

/* ── 지도 위 깃발 ── */
function renderFlags() {
  const layer = $("#kr-flags", root);
  const outside = $("#kr-outside", root);
  if (!layer) return;
  layer.innerHTML = "";
  const trips = store.tripsList();
  const onMap = trips.filter((t) => inKorea(t.lat, t.lng));
  const offMap = trips.filter((t) => !inKorea(t.lat, t.lng));

  const placed = [];
  for (const t of onMap) {
    const pos = pctOf(t.lat, t.lng);
    const label = regionName(t);
    const btn = el("button", {
      class: "kr-flag",
      style: { left: `${pos.left}%`, top: `${pos.top}%` },
      "aria-label": `${label} ${flagDateText(t)} 여행 열기`,
      onclick: () => showTrip(t.id),
    }, [
      el("span", { class: "kf-chip" }, [
        el("b", { text: label }),
        el("i", { text: flagDateText(t) }),
      ]),
      el("span", { class: "kf-pole" }),
      el("span", { class: "kf-dot" }),
    ]);
    layer.append(btn);
    // 라벨끼리 겹치면 위아래로 살짝 밀어 줍니다
    let dy = 0;
    for (const cand of [0, -26, -52, 26, -78]) {
      btn.style.transform = `translate(-50%, calc(-100% + ${cand}px))`;
      const r = btn.getBoundingClientRect();
      if (!placed.some((p) => overlaps(p, r))) { dy = cand; placed.push(r); break; }
      if (cand === -78) placed.push(btn.getBoundingClientRect());
    }
    btn.style.transform = `translate(-50%, calc(-100% + ${dy}px))`;
  }

  if (outside) {
    outside.innerHTML = "";
    if (!offMap.length) { outside.classList.add("hidden"); return; }
    outside.classList.remove("hidden");
    outside.append(el("span", { class: "ko-lb", text: "✈️ 지도 밖" }));
    for (const t of offMap) {
      outside.append(el("button", {
        class: "chip",
        text: `${regionName(t)} · ${flagDateText(t)}`,
        onclick: () => showTrip(t.id),
      }));
    }
  }
}

function overlaps(a, b) {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

/* ── 목록 ── */
function renderList() {
  const box = $("#t-list", root);
  if (!box) return;
  box.innerHTML = "";
  const trips = store.tripsList();
  if (!trips.length) {
    box.append(el("div", { class: "empty", html: "<span class='big'>🗺️</span>아직 다녀온 곳이 없어요.<br/>‘+ 여행지’로 첫 추억을 남겨 보세요." }));
    return;
  }
  for (const t of trips) {
    const cover = t.cover
      ? el("img", { class: "trip-cover zoomable", src: t.cover, alt: "" })
      : el("div", { class: "trip-cover", text: "🧳" });
    cover.addEventListener("click", (e) => { e.stopPropagation(); openTripPhotos(t); });
    const nights = nightsText(t);
    const card = el("div", { class: "trip-card", onclick: () => showTrip(t.id) }, [
      cover,
      el("div", { style: { minWidth: "0", flex: "1" } }, [
        el("div", { class: "ttl", text: t.title || "이름 없는 여행" }),
        el("div", { class: "meta", text: [dateRangeText(t), nights, t.place].filter(Boolean).join(" · ") }),
        t.memo ? el("div", { class: "meta", text: "💭 " + t.memo }) : null,
        el("div", { class: "meta", text: `📷 사진 ${t.photoCount || 0}장` }),
      ]),
    ]);
    box.append(card);
  }
}

async function openTripPhotos(t) {
  let val = null;
  try { val = await readPath(store.code, `photos/${t.id}`); } catch (e) { console.warn(e); }
  const list = Object.values(val || {}).filter((d) => typeof d === "string");
  if (!list.length) return toast("아직 담은 사진이 없어요", { icon: "📷" });
  openLightbox(list, 0);
}

/* ── 여행 추가/수정 ── */
function tripForm(tripId) {
  const existing = tripId ? { id: tripId, ...(store.trips?.[tripId] || {}) } : null;
  const title = el("input", { class: "input", placeholder: "예) 대전 나들이", value: existing?.title || "" });
  const start = el("input", { class: "input", type: "date", value: tripStart(existing) || todayStr() });
  const end = el("input", { class: "input", type: "date", value: existing?.endDate || "" });
  const region = el("input", { class: "input", placeholder: "예) 대전", value: existing ? regionName(existing) : "", maxlength: "8" });
  const place = el("input", { class: "input", placeholder: "장소 이름", value: existing?.place || "" });
  const memo = el("input", { class: "input", placeholder: "한 줄 추억 (예: 성심당 빵이 최고!)", value: existing?.memo || "" });
  const searchInput = el("input", { class: "input", placeholder: "🔍 장소 검색 (예: 성산일출봉)" });
  const results = el("div", { style: { display: "grid", gap: "4px", margin: "6px 0 0" } });
  const photoInput = el("input", { type: "file", accept: "image/*", multiple: true, class: "input" });
  const preview = el("div", { class: "trip-photos" });

  let coords = typeof existing?.lat === "number" && typeof existing?.lng === "number"
    ? { lat: existing.lat, lng: existing.lng } : null;
  let regionTouched = !!(existing && existing.region);

  const pin = el("div", { class: "pick-pin hidden" });
  const pickWrap = el("div", { class: "kr-map kr-pick", style: { aspectRatio: `${MAP.w} / ${MAP.h}` }, html: svgMarkup() });
  pickWrap.append(pin);
  const coordHint = el("div", { class: "hint", style: { margin: "6px 0 12px" }, text: "지도를 눌러 위치를 콕 찍거나, 아래 지역 버튼·검색으로 골라 주세요." });

  function placePin() {
    if (!coords) { pin.classList.add("hidden"); return; }
    const p = llToXY(coords.lat, coords.lng);
    pin.style.left = `${(p.x / MAP.w) * 100}%`;
    pin.style.top = `${(p.y / MAP.h) * 100}%`;
    pin.classList.remove("hidden");
    coordHint.textContent = `📍 ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;
  }
  function setCoords(ll) {
    coords = { lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) };
    placePin();
    autoRegion();
  }
  function autoRegion() {
    if (regionTouched) return;
    region.value = regionName({ title: title.value, place: place.value, lat: coords?.lat, lng: coords?.lng });
  }

  title.addEventListener("input", autoRegion);
  place.addEventListener("input", autoRegion);
  region.addEventListener("input", () => { regionTouched = !!region.value.trim(); });

  /* 주요 지역 버튼 */
  const chipBtns = [];
  const chips = el("div", { class: "pick-chips" });
  for (const g of PLACE_GROUPS) {
    chips.append(el("div", { class: "pick-gt", text: g.name }));
    const row = el("div", { class: "place-chips" });
    for (const p of g.places) {
      const b = el("button", { class: "chip", type: "button", text: p.n, onclick: () => {
        setCoords({ lat: p.lat, lng: p.lng });
        place.value = p.n;
        region.value = p.n; regionTouched = true;
        chipBtns.forEach((x) => x.classList.toggle("on", x.textContent === p.n));
        results.innerHTML = "";
      } });
      chipBtns.push(b);
      row.append(b);
    }
    chips.append(row);
  }

  pickWrap.addEventListener("click", (e) => {
    const r = pickWrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = ((e.clientX - r.left) / r.width) * MAP.w;
    const y = ((e.clientY - r.top) / r.height) * MAP.h;
    chipBtns.forEach((b) => b.classList.remove("on"));
    setCoords(xyToLL(x, y));
  });

  /* 장소 검색 (OpenStreetMap Nominatim) */
  let searchTimer = null;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    results.innerHTML = "";
    if (q.length < 2) return;
    searchTimer = setTimeout(async () => {
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=ko&q=${encodeURIComponent(q)}`, { headers: { Accept: "application/json" } });
        const list = await res.json();
        if (!list.length) { results.append(el("div", { class: "hint", text: "검색 결과가 없어요. 지도를 직접 눌러 보세요." })); return; }
        for (const r of list) {
          results.append(el("button", {
            class: "chip", type: "button", style: { justifyContent: "flex-start", textAlign: "left", width: "100%" },
            text: "📍 " + (r.display_name || "").slice(0, 70),
            onclick: () => {
              chipBtns.forEach((b) => b.classList.remove("on"));
              setCoords({ lat: +r.lat, lng: +r.lon });
              const nm = (r.name || (r.display_name || "").split(",")[0] || "").trim();
              if (nm) place.value = nm;
              regionTouched = false;
              autoRegion();
              results.innerHTML = "";
            },
          }));
        }
      } catch (e) {
        results.append(el("div", { class: "hint", text: "검색을 못 했어요. 지도를 직접 눌러 주세요." }));
      }
    }, 450);
  });

  photoInput.addEventListener("change", async () => {
    preview.innerHTML = "";
    for (const f of [...photoInput.files].slice(0, 8)) {
      try {
        const t = await compressImage(f, { maxW: 360, quality: 0.6 });
        preview.append(el("div", {}, [el("img", { src: t, alt: "", style: { width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: "12px" } })]));
      } catch (e) {}
    }
  });

  const body = el("div");
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "여행 제목" }), title]));
  body.append(el("div", { class: "field-row" }, [
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "시작일" }), start]),
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "종료일 (당일이면 비워 두세요)" }), end]),
  ]));
  body.append(el("div", { class: "field-row" }, [
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "짧은 지역명" }), region]),
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "장소" }), place]),
  ]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "한 줄 추억" }), memo]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "장소 찾기" }), searchInput]), results);
  body.append(pickWrap);
  body.append(coordHint);
  body.append(chips);
  body.append(el("label", { class: "fld", style: { marginTop: "12px" } }, [el("span", { class: "lb", text: existing ? "사진 더 담기 (선택)" : "사진 (여러 장 선택 가능)" }), photoInput]));
  body.append(preview);

  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", type: "button", text: "취소", onclick: () => m.close() }),
    el("button", { class: "btn", type: "button", text: existing ? "저장" : "추가하기", onclick: () => save() }),
  ]);

  async function save() {
    const tt = title.value.trim();
    if (!tt) return toast("여행 제목을 적어 주세요", { icon: "✏️" });
    const sd = start.value || todayStr();
    const ed = end.value && end.value !== sd ? end.value : "";
    if (ed && ed < sd) return toast("종료일이 시작일보다 빨라요", { icon: "🗓️" });
    const btn = foot.querySelector(".btn:last-child");
    btn.disabled = true; btn.textContent = "저장 중…";
    try {
      const tripId = existing?.id || randomId("trip");
      let cover = existing?.cover || "";
      let count = existing?.photoCount || 0;
      const files = [...photoInput.files].slice(0, 8);
      for (const f of files) {
        const data = await compressImage(f, { maxW: 800, quality: 0.65 });
        const thumb = await compressImage(f, { maxW: 360, quality: 0.6 });
        if (!cover) cover = thumb;
        await writePath(store.code, `photos/${tripId}/${randomId("p")}`, data);
        count++;
      }
      const payload = {
        title: tt,
        startDate: sd,
        endDate: ed || null,
        date: sd, // 예전 버전 호환
        region: (region.value.trim() || regionName({ title: tt, place: place.value, lat: coords?.lat, lng: coords?.lng })).slice(0, 8),
        place: place.value.trim(),
        memo: memo.value.trim(),
        lat: coords ? coords.lat : null,
        lng: coords ? coords.lng : null,
        cover: cover || null,
        photoCount: count,
        updatedAt: Date.now(),
      };
      if (!existing) {
        payload.createdBy = store.meId;
        payload.createdAt = Date.now();
      }
      await mergePath(store.code, `trips/${tripId}`, payload);
      m.close();
      toast(existing ? "여행 기록을 고쳤어요" : "여행지를 저장했어요", {
        icon: "🗺️",
        sub: files.length ? `사진 ${files.length}장도 함께 담았어요` : "",
      });
    } catch (e) {
      btn.disabled = false; btn.textContent = existing ? "저장" : "추가하기";
      toast("저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
    }
  }

  const m = openModal({ title: existing ? "여행 기록 수정" : "새 여행지", body, footer: foot, wide: true });
  if (coords) placePin();
  if (region.value.trim()) chipBtns.forEach((b) => b.classList.toggle("on", b.textContent === region.value.trim()));
  setTimeout(() => title.focus(), 150);
}

/* ── 여행 상세 ── */
function showTrip(tripId) {
  const t = store.trips?.[tripId];
  if (!t) return;
  const photosArr = [];
  const grid = el("div", { class: "trip-photos" });
  const body = el("div");
  body.append(el("div", { class: "trip-when" }, [
    el("span", { class: "tw-date", text: "🗓 " + dateRangeText(t) }),
    nightsText(t) ? el("span", { class: "tw-n", text: nightsText(t) }) : null,
  ]));
  if (t.place) body.append(el("div", { class: "trip-where", text: "📍 " + t.place }));
  if (t.memo) body.append(el("p", { class: "trip-memo", text: "💭 " + t.memo }));
  body.append(el("div", { class: "hint", style: { margin: "10px 0 0" }, text: "사진을 누르면 크게 볼 수 있어요." }));
  body.append(grid);

  const addInput = el("input", { type: "file", accept: "image/*", multiple: true, style: { display: "none" } });
  const addBtn = el("button", { class: "btn ghost wide", text: "📷 사진 더 담기", onclick: () => addInput.click() });
  addInput.addEventListener("change", async () => {
    const files = [...addInput.files].slice(0, 8);
    if (!files.length) return;
    addBtn.disabled = true; addBtn.textContent = "사진 담는 중…";
    let count = t.photoCount || 0;
    let cover = t.cover || "";
    for (const f of files) {
      const data = await compressImage(f, { maxW: 800, quality: 0.65 });
      const thumb = await compressImage(f, { maxW: 360, quality: 0.6 });
      if (!cover) cover = thumb;
      await writePath(store.code, `photos/${tripId}/${randomId("p")}`, data);
      count++;
    }
    await mergePath(store.code, `trips/${tripId}`, { photoCount: count, cover });
    addBtn.disabled = false; addBtn.textContent = "📷 사진 더 담기";
    toast(`사진 ${files.length}장을 담았어요`, { icon: "📷" });
  });

  let unsub = null;
  const foot = el("div", { class: "modal-foot" }, [
    el("button", {
      class: "btn soft", text: "삭제", onclick: async () => {
        if (!(await confirmDialog({ title: "여행 기록 삭제", message: `“${t.title || "여행"}” 기록과 사진을 지울까요? 되돌릴 수 없어요.`, okText: "삭제", danger: true }))) return;
        await removePath(store.code, `trips/${tripId}`);
        await removePath(store.code, `photos/${tripId}`);
        d.close();
      },
    }),
    el("button", { class: "btn ghost", text: "수정", onclick: () => { d.close(); tripForm(tripId); } }),
    el("button", { class: "btn", text: "닫기", onclick: () => d.close() }),
  ]);

  const d = openModal({ title: t.title || "여행 기록", body, footer: foot, wide: true });
  d.bodyEl.append(el("div", { style: { display: "grid", gap: "10px", marginTop: "12px" } }, [addInput, addBtn]));
  const origClose = d.close;
  d.close = () => { if (unsub) { unsub(); unsub = null; } origClose(); };

  grid.append(el("div", { class: "hint", text: "사진을 불러오는 중…" }));
  unsub = listen(store.code, `photos/${tripId}`, (val) => {
    grid.innerHTML = "";
    photosArr.length = 0;
    const entries = Object.values(val || {}).filter((v) => typeof v === "string");
    if (!entries.length) { grid.append(el("div", { class: "hint", text: "아직 담은 사진이 없어요." })); return; }
    entries.forEach((data, idx) => {
      photosArr.push(data);
      const im = el("img", { src: data, alt: "", loading: "lazy", class: "zoomable" });
      im.addEventListener("click", () => openLightbox(photosArr, idx));
      grid.append(im);
    });
  });
}
