const audio = document.getElementById("audio");
const weekTabs = document.getElementById("week-tabs");
const trackListEl = document.getElementById("track-list");
const listTitleEl = document.getElementById("list-title");
const playAllBtn = document.getElementById("play-all");
const plWeek = document.getElementById("pl-week");
const plTitle = document.getElementById("pl-title");
const seek = document.getElementById("pl-seek");
const curEl = document.getElementById("pl-cur");
const durEl = document.getElementById("pl-dur");
const prevBtn = document.getElementById("pl-prev");
const nextBtn = document.getElementById("pl-next");
const playBtn = document.getElementById("pl-play");
const playIcon = document.getElementById("pl-play-icon");
const modesEl = document.getElementById("pl-modes");
const errorEl = document.getElementById("pl-error");

const ICON_PLAY = '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor"/></svg>';

const MODES = [
  { id: "sequence", label: "➡️ 순서대로" },
  { id: "loop", label: "🔁 전체 반복" },
  { id: "one", label: "🔂 한 곡 반복" },
  { id: "shuffle", label: "🔀 셔플" },
];

let viewId = PLAYLISTS[0].id; // 화면에 보이는 주차
let playId = PLAYLISTS[0].id; // 실제로 재생 중인(또는 마지막으로 재생한) 주차
let index = 0;
let mode = "loop";
let shuffleBag = [];
let history = []; // 셔플 모드에서 "이전 곡"용
let dragging = false;

const byId = (id) => PLAYLISTS.find((p) => p.id === id);
const currentList = () => byId(playId);
const currentTrack = () => currentList().tracks[index];

function fmt(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/* ---------- 목록 / 탭 렌더링 ---------- */

function renderTabs() {
  weekTabs.innerHTML = PLAYLISTS.map(
    (p) =>
      `<button class="tab-btn${p.id === viewId ? " active" : ""}" data-id="${p.id}" type="button">${p.week}주차 · ${p.name}</button>`
  ).join("");
  weekTabs.querySelectorAll(".tab-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      viewId = btn.dataset.id;
      renderTabs();
      renderList();
    })
  );
}

function renderModes() {
  modesEl.innerHTML = MODES.map(
    (m) => `<button class="tab-btn${m.id === mode ? " active" : ""}" data-mode="${m.id}" type="button" aria-pressed="${m.id === mode}">${m.label}</button>`
  ).join("");
  modesEl.querySelectorAll(".tab-btn").forEach((btn) =>
    btn.addEventListener("click", () => setMode(btn.dataset.mode))
  );
}

function renderList() {
  const pl = byId(viewId);
  listTitleEl.textContent = `${pl.week}주차 · ${pl.name} (${pl.tracks.length}곡)`;
  trackListEl.innerHTML = pl.tracks
    .map((t, i) => {
      const isCurrent = pl.id === playId && i === index;
      const playing = isCurrent && !audio.paused;
      return `
        <li>
          <button class="track-item${isCurrent ? " current" : ""}${playing ? " playing" : ""}" data-i="${i}" type="button">
            <span class="track-num">${playing ? "♪" : i + 1}</span>
            <span class="track-text">
              <span class="track-title">${t.title}</span>
              <span class="track-desc">${t.desc}</span>
            </span>
            <span class="track-time">${fmt(t.seconds)}</span>
          </button>
        </li>`;
    })
    .join("");
  trackListEl.querySelectorAll(".track-item").forEach((btn) =>
    btn.addEventListener("click", () => onTrackClick(pl.id, Number(btn.dataset.i)))
  );
}

/* ---------- 재생 제어 ---------- */

function resetShuffle() {
  shuffleBag = [];
  history = [];
}

function loadTrack(i, autoplay) {
  index = i;
  const t = currentTrack();
  errorEl.hidden = true;
  audio.src = t.file;
  audio.loop = mode === "one";
  updateNowPlaying();
  updateMediaSession();
  if (autoplay) {
    audio.play().catch(() => {});
  }
}

function updateNowPlaying() {
  const pl = currentList();
  const t = currentTrack();
  plWeek.textContent = `${pl.week}주차 · ${pl.name}`;
  plTitle.textContent = t.title;
  durEl.textContent = fmt(t.seconds);
  curEl.textContent = "0:00";
  seek.value = 0;
  renderList();
}

function onTrackClick(listId, i) {
  if (listId === playId && i === index) {
    togglePlay();
    return;
  }
  if (listId !== playId) {
    playId = listId;
    resetShuffle();
  }
  loadTrack(i, true);
}

function togglePlay() {
  if (audio.paused) {
    audio.play().catch(() => {});
  } else {
    audio.pause();
  }
}

function pickShuffle() {
  const n = currentList().tracks.length;
  if (shuffleBag.length === 0) {
    shuffleBag = [];
    for (let i = 0; i < n; i++) if (i !== index) shuffleBag.push(i);
  }
  const pick = Math.floor(Math.random() * shuffleBag.length);
  return shuffleBag.splice(pick, 1)[0];
}

// fromEnded: 곡이 끝나서 자동으로 넘어가는 경우 true, 버튼을 눌러 넘기는 경우 false
function nextIndex(fromEnded) {
  const n = currentList().tracks.length;
  if (mode === "shuffle") return pickShuffle();
  if (index + 1 < n) return index + 1;
  if (mode === "loop" || mode === "one" || !fromEnded) return 0;
  return null; // 순서대로 모드에서 마지막 곡이 끝남
}

function goNext(fromEnded) {
  const ni = nextIndex(fromEnded);
  if (ni === null) {
    // 목록 끝: 첫 곡으로 돌아가 멈춤
    audio.pause();
    loadTrack(0, false);
    return;
  }
  if (mode === "shuffle") history.push(index);
  loadTrack(ni, true);
}

function goPrev() {
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const n = currentList().tracks.length;
  if (mode === "shuffle" && history.length) {
    loadTrack(history.pop(), true);
  } else if (index > 0) {
    loadTrack(index - 1, true);
  } else if (mode === "sequence") {
    audio.currentTime = 0;
  } else {
    loadTrack(n - 1, true);
  }
}

function setMode(m) {
  mode = m;
  audio.loop = m === "one";
  resetShuffle();
  renderModes();
}

function playAllFromTop() {
  playId = viewId;
  resetShuffle();
  loadTrack(mode === "shuffle" ? Math.floor(Math.random() * currentList().tracks.length) : 0, true);
}

/* ---------- 이벤트 ---------- */

audio.addEventListener("play", () => {
  playIcon.innerHTML = ICON_PAUSE;
  playBtn.setAttribute("aria-label", "일시정지");
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
  renderList();
});

audio.addEventListener("pause", () => {
  playIcon.innerHTML = ICON_PLAY;
  playBtn.setAttribute("aria-label", "재생");
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
  renderList();
});

audio.addEventListener("ended", () => goNext(true));

audio.addEventListener("loadedmetadata", () => {
  durEl.textContent = fmt(Math.round(audio.duration));
  updatePositionState();
});

audio.addEventListener("timeupdate", () => {
  curEl.textContent = fmt(audio.currentTime);
  if (!dragging && audio.duration) {
    seek.value = Math.round((audio.currentTime / audio.duration) * 1000);
  }
});

audio.addEventListener("error", () => {
  errorEl.hidden = false;
});

seek.addEventListener("pointerdown", () => (dragging = true));
seek.addEventListener("pointerup", () => (dragging = false));
seek.addEventListener("pointercancel", () => (dragging = false));
seek.addEventListener("change", () => (dragging = false));
seek.addEventListener("input", () => {
  if (audio.duration) {
    audio.currentTime = (seek.value / 1000) * audio.duration;
    curEl.textContent = fmt(audio.currentTime);
  }
});

prevBtn.addEventListener("click", goPrev);
nextBtn.addEventListener("click", () => goNext(false));
playBtn.addEventListener("click", togglePlay);
playAllBtn.addEventListener("click", playAllFromTop);

/* ---------- 잠금화면 / 이어폰 제어 ---------- */

function updateMediaSession() {
  if (!("mediaSession" in navigator)) return;
  const pl = currentList();
  const t = currentTrack();
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title,
    artist: "토미쌤 잉글리시",
    album: `${pl.week}주차 · ${pl.name}`,
  });
}

function updatePositionState() {
  if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
  if (!isFinite(audio.duration)) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: audio.duration,
      playbackRate: audio.playbackRate,
      position: Math.min(audio.currentTime, audio.duration),
    });
  } catch (e) {
    // 일부 브라우저는 setPositionState를 지원하지 않음
  }
}

if ("mediaSession" in navigator) {
  const ms = navigator.mediaSession;
  ms.setActionHandler("play", () => audio.play().catch(() => {}));
  ms.setActionHandler("pause", () => audio.pause());
  ms.setActionHandler("previoustrack", goPrev);
  ms.setActionHandler("nexttrack", () => goNext(false));
  ms.setActionHandler("seekto", (d) => {
    if (d.seekTime != null) audio.currentTime = d.seekTime;
  });
}

/* ---------- 시작 ---------- */

// 주소 뒤의 #body / #family / #numbers / #colors 로 해당 주차를 바로 열기 (자동 재생은 하지 않음)
const fromHash = byId(location.hash.slice(1));
if (fromHash) {
  viewId = fromHash.id;
  playId = fromHash.id;
}

playIcon.innerHTML = ICON_PLAY;
renderTabs();
renderModes();
loadTrack(0, false);
