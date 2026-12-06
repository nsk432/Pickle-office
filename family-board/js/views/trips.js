// 여행 지도 & 추억 앨범 — Leaflet + OpenStreetMap, 사진은 브라우저에서 압축해 DB에 저장
import { $, el, esc, toast, openModal, confirmDialog, todayStr, compressImage, dataUrlKB, randomId } from "../util.js";
import { mergePath, writePath, removePath, listen } from "../db.js";
import { store } from "../store.js";

let root = null;
let map = null;
let layer = null;
let shown = false;
let unsubPhotos = null;

export function mount(container) {
  root = container;
  if (map) { try { map.remove(); } catch (e) {} }
  map = null; layer = null;
  container.innerHTML = `
    <section>
      <div class="card" style="padding:10px">
        <div id="map"></div>
      </div>
      <div class="card">
        <div class="card-h">
          <h3>🧳 다녀온 곳</h3>
          <span class="spacer"></span>
          <button class="btn sm ghost" id="t-add">+ 여행지</button>
        </div>
        <div id="t-list"></div>
      </div>
      <p class="hint center" style="margin:0 10px 10px">지도 핀을 눌러도 추억을 볼 수 있어요. 사진은 자동으로 가로 800px·JPEG 65%로 줄여 저장해 무료 용량을 아껴요.</p>
    </section>`;
  initMap();
  $("#t-add", root).addEventListener("click", () => tripForm());
  update();
  setTimeout(() => map && map.invalidateSize(), 300);
}

export function onShow() {
  shown = true;
  if (map) setTimeout(() => map.invalidateSize(), 120);
}

export function unmount() {
  shown = false;
  if (unsubPhotos) { unsubPhotos(); unsubPhotos = null; }
}

function initMap() {
  if (!window.L) { setTimeout(initMap, 200); return; }
  if (map) return;
  const div = $("#map", root);
  if (!div) return;
  map = window.L.map(div, { zoomControl: true, attributionControl: true }).setView([37.759, 126.78], 10);
  window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);
  layer = window.L.layerGroup().addTo(map);
  shown = true;
}

function pinIcon() {
  return window.L.divIcon({
    className: "",
    html: '<div class="pin-dot" style="width:16px;height:16px"></div>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    popupAnchor: [0, -8],
  });
}

export function update() {
  if (!root || !root.isConnected) return;
  renderList();
  renderMarkers();
}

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
    const cover = t.cover ? el("img", { class: "trip-cover", src: t.cover, alt: "" }) : el("div", { class: "trip-cover", text: "🧳" });
    const card = el("div", { class: "trip-card", onclick: () => showTrip(t.id) }, [
      cover,
      el("div", { style: { minWidth: "0", flex: "1" } }, [
        el("div", { class: "ttl", text: t.title || "이름 없는 여행" }),
        el("div", { class: "meta", text: [t.date, t.place].filter(Boolean).join(" · ") }),
        t.memo ? el("div", { class: "meta", text: "💭 " + t.memo }) : null,
        el("div", { class: "meta", text: `📷 사진 ${t.photoCount || 0}장` }),
      ]),
    ]);
    box.append(card);
  }
}

function renderMarkers() {
  if (!map || !layer) return;
  layer.clearLayers();
  const trips = store.tripsList().filter((t) => typeof t.lat === "number" && typeof t.lng === "number");
  for (const t of trips) {
    const m = window.L.marker([t.lat, t.lng], { icon: pinIcon() }).addTo(layer);
    const html = `<div style="min-width:150px">
      ${t.cover ? `<img src="${t.cover}" style="width:100%;border-radius:10px;margin-bottom:6px" alt=""/>` : ""}
      <b>${esc(t.title || "여행")}</b><br/>
      <span style="color:#888;font-size:12px">${esc(t.date || "")} ${esc(t.place || "")}</span>
      ${t.memo ? `<div style="margin-top:4px;font-size:12px">💭 ${esc(t.memo)}</div>` : ""}
    </div>`;
    m.bindPopup(html);
    m.on("click", () => {});
  }
  if (trips.length === 1) map.setView([trips[0].lat, trips[0].lng], 11);
  else if (trips.length > 1) map.fitBounds(trips.map((t) => [t.lat, t.lng]), { padding: [30, 30], maxZoom: 12 });
}

/* ── 여행지 추가 ── */
function tripForm() {
  if (!window.L) return toast("지도를 아직 불러오는 중이에요", { icon: "🗺️" });
  const title = el("input", { class: "input", placeholder: "예) 싱가포르 가족여행" });
  const date = el("input", { class: "input", type: "date", value: todayStr() });
  const place = el("input", { class: "input", placeholder: "장소 이름 (검색하거나 지도를 눌러 지정)" });
  const memo = el("input", { class: "input", placeholder: "한 줄 추억 (예: 마리나베이 야경이 최고!)" });
  const searchInput = el("input", { class: "input", placeholder: "🔍 장소 검색 (예: 제주 성산일출봉)" });
  const results = el("div", { style: { display: "grid", gap: "4px", marginBottom: "8px" } });
  const mapDiv = el("div", { class: "map-pick" });
  const photoInput = el("input", { type: "file", accept: "image/*", multiple: true, class: "input" });
  const preview = el("div", { class: "trip-photos" });

  let coords = null;
  const body = el("div");
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "여행 제목" }), title]));
  body.append(el("div", { class: "field-row" }, [
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "날짜" }), date]),
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "장소" }), place]),
  ]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "한 줄 추억" }), memo]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "장소 찾기" }), searchInput]));
  body.append(results);
  body.append(mapDiv);
  body.append(el("div", { class: "hint", style: { marginBottom: "10px" }, text: "지도를 눌러 위치를 콕 찍어도 돼요." }));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "사진 (여러 장 선택 가능)" }), photoInput]));
  body.append(preview);

  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }),
    el("button", {
      class: "btn", text: "저장", onclick: async () => {
        if (!title.value.trim()) return toast("여행 제목을 적어 주세요", { icon: "✏️" });
        if (!coords) return toast("지도에서 위치를 골라 주세요", { icon: "📍" });
        const btn = foot.querySelector(".btn:last-child");
        btn.disabled = true; btn.textContent = "저장 중…";
        try {
          const tripId = randomId("trip");
          const files = [...photoInput.files].slice(0, 8);
          let cover = "";
          let count = 0;
          for (const f of files) {
            const data = await compressImage(f, { maxW: 800, quality: 0.65 });
            const thumb = await compressImage(f, { maxW: 360, quality: 0.6 });
            if (!cover) cover = thumb;
            await writePath(store.code, `photos/${tripId}/${randomId("p")}`, data);
            count++;
          }
          await writePath(store.code, `trips/${tripId}`, {
            title: title.value.trim(), date: date.value, place: place.value.trim(),
            memo: memo.value.trim(), lat: coords.lat, lng: coords.lng,
            cover, photoCount: count, createdBy: store.meId, createdAt: Date.now(),
          });
          m.close();
          toast("여행지를 저장했어요", { icon: "🗺️", sub: count ? `사진 ${count}장도 함께 담았어요` : "" });
        } catch (e) {
          btn.disabled = false; btn.textContent = "저장";
          toast("저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
        }
      },
    }),
  ]);

  const m = openModal({ title: "새 여행지", body, footer: foot, wide: true, onMount: () => {
    setTimeout(() => {
      const pm = window.L.map(mapDiv, { zoomControl: true }).setView([37.759, 126.78], 9);
      window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(pm);
      let marker = null;
      pm.on("click", (e) => {
        coords = { lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) };
        if (marker) marker.setLatLng(e.latlng); else marker = window.L.marker(e.latlng, { icon: pinIcon() }).addTo(pm);
        if (!place.value.trim()) place.value = `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;
      });
      pm.invalidateSize();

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
                class: "chip", style: { justifyContent: "flex-start", textAlign: "left", width: "100%" },
                text: "📍 " + (r.display_name || "").slice(0, 70),
                onclick: () => {
                  coords = { lat: +r.lat, lng: +r.lon };
                  pm.setView([coords.lat, coords.lng], 13);
                  if (marker) marker.setLatLng([coords.lat, coords.lng]);
                  else marker = window.L.marker([coords.lat, coords.lng], { icon: pinIcon() }).addTo(pm);
                  const nm = (r.name || r.display_name.split(",")[0] || "").trim();
                  if (nm) place.value = nm;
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
    }, 120);
  } });
  setTimeout(() => title.focus(), 150);
}

/* ── 여행 상세 ── */
function showTrip(tripId) {
  const t = store.trips?.[tripId];
  if (!t) return;
  const photos = el("div", { class: "trip-photos" });
  const body = el("div");
  body.append(el("div", { class: "meta", style: { marginBottom: "8px" } }, [
    el("span", { text: [t.date, t.place].filter(Boolean).join(" · "), class: "hint" }),
  ]));
  if (t.memo) body.append(el("p", { text: "💭 " + t.memo, style: { margin: "0 0 12px", fontSize: ".94rem" } }));
  if (t.photoCount) body.append(el("div", { class: "hint", style: { marginBottom: "4px" }, text: `사진 ${t.photoCount}장` }));
  body.append(photos);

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
    loadPhotos();
  });

  const foot = el("div", { class: "modal-foot" }, [
    el("button", {
      class: "btn soft", text: "삭제", onclick: async () => {
        if (!(await confirmDialog({ title: "여행 기록 삭제", message: `“${t.title}” 기록과 사진을 지울까요? 되돌릴 수 없어요.`, okText: "삭제", danger: true }))) return;
        await removePath(store.code, `trips/${tripId}`);
        await removePath(store.code, `photos/${tripId}`);
        d.close();
      },
    }),
    el("button", { class: "btn", text: "닫기", onclick: () => d.close() }),
  ]);

  const d = openModal({ title: (t.place || "여행") + "", body, footer: foot, wide: true });
  d.bodyEl.querySelector("h3");
  const head = d.modal.querySelector(".modal-h h3");
  if (head) head.textContent = t.title || "여행 기록";
  d.bodyEl.append(el("div", { style: { display: "grid", gap: "10px", marginTop: "10px" } }, [addInput, addBtn]));

  function loadPhotos() {
    photos.innerHTML = "";
    photos.append(el("div", { class: "hint", text: "사진을 불러오는 중…" }));
    if (unsubPhotos) { unsubPhotos(); unsubPhotos = null; }
    let first = true;
    unsubPhotos = listen(store.code, `photos/${tripId}`, (val) => {
      photos.innerHTML = "";
      const entries = Object.values(val || {});
      if (!entries.length) { photos.append(el("div", { class: "hint", text: "아직 담은 사진이 없어요." })); return; }
      for (const data of entries) {
        if (typeof data !== "string") continue;
        photos.append(el("img", { src: data, alt: "", loading: "lazy" }));
      }
      if (first) { first = false; }
    });
  }
  loadPhotos();
}
