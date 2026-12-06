import { findNowPlaying, loadSettings, buildText, xLength, openIntent, siteName, cleanTitle } from "./shared.js";

const $ = (id) => document.getElementById(id);
let settings;

function updateCount() {
  const n = xLength($("text").value);
  $("count").textContent = `${n} / 280`;
  $("count").classList.toggle("over", n > 280);
}

async function load() {
  settings = await loadSettings();
  const np = await findNowPlaying();
  $("empty").hidden = !!np;
  $("found").hidden = !np;
  if (!np) return;

  $("title").textContent = settings.stripTags ? cleanTitle(np.title) : np.title;
  $("artist").textContent = np.artist || "";
  $("site").textContent = siteName(np.url) + (np.state === "playing" || np.mediaPlaying ? " ・再生中" : " ・一時停止中");
  if (np.artwork) {
    $("art").src = np.artwork;
    $("art").hidden = false;
  } else {
    $("art").hidden = true;
  }
  $("text").value = buildText(np, settings);
  updateCount();
  $("text").focus();
}

$("text").addEventListener("input", updateCount);
$("reload").addEventListener("click", load);
$("retry").addEventListener("click", load);
$("post").addEventListener("click", async () => {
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
