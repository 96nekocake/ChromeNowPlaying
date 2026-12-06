import { loadSettings, saveSettings, DEFAULT_SETTINGS } from "./shared.js";

const $ = (id) => document.getElementById(id);

function fill(s) {
  $("template").value = s.template;
  $("openMode").value = s.openMode;
  $("stripTags").checked = s.stripTags;
  $("copyArtwork").checked = s.copyArtwork;
}

function flash(msg) {
  $("status").textContent = msg;
  setTimeout(() => ($("status").textContent = ""), 1500);
}

$("save").addEventListener("click", async () => {
  await saveSettings({
    template: $("template").value,
    openMode: $("openMode").value,
    stripTags: $("stripTags").checked,
    copyArtwork: $("copyArtwork").checked
  });
  flash("保存しました");
});

$("reset").addEventListener("click", async () => {
  await saveSettings(DEFAULT_SETTINGS);
  fill(DEFAULT_SETTINGS);
  flash("初期値に戻しました");
});

loadSettings().then(fill);
