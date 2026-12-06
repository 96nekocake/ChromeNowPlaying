import {
  findNowPlaying,
  loadSettings,
  buildText,
  xLength,
  openIntent,
  siteName,
  cleanTitle,
  copyArtwork
} from "./shared.js";

const $ = (id) => document.getElementById(id);
let settings;
let current = null;

function updateCount() {
  const n = xLength($("text").value);
  $("count").textContent = `${n} / 280`;
  $("count").classList.toggle("over", n > 280);
}

function note(msg) {
  $("artNote").textContent = msg;
  $("artNote").hidden = !msg;
}

async function load() {
  settings = await loadSettings();
  const np = await findNowPlaying();
  current = np;
  $("empty").hidden = !!np;
  $("found").hidden = !np;
  note("");
  if (!np) return;

  $("title").textContent = settings.stripTags ? cleanTitle(np.title) : np.title;
  $("artist").textContent = np.artist || "";
  $("site").textContent = siteName(np.url) + (np.state === "playing" || np.mediaPlaying ? " ・再生中" : " ・一時停止中");
  if (np.artwork) {
    $("art").src = np.artwork;
    $("art").hidden = false;
    if (settings.copyArtwork) note("開くとジャケットがコピーされます。投稿画面で Ctrl+V で貼れます。");
  } else {
    $("art").hidden = true;
  }
  $("text").value = buildText(np, settings);
  updateCount();
  $("text").focus();
}

async function tryCopy() {
  try {
    return await copyArtwork(current);
  } catch (e) {
    console.warn("ジャケットのコピーに失敗", e);
    return false;
  }
}

$("text").addEventListener("input", updateCount);
$("reload").addEventListener("click", load);
$("retry").addEventListener("click", load);

$("art").addEventListener("click", async () => {
  note((await tryCopy()) ? "ジャケットをコピーしました" : "ジャケットをコピーできませんでした");
});

$("post").addEventListener("click", async () => {
  // ウィンドウを開くとポップアップが閉じるので、コピーは先に済ませる
  if (settings.copyArtwork && current && current.artwork) await tryCopy();
  await openIntent($("text").value, settings);
  window.close();
});

$("text").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("post").click();
});

$("options").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

load();
