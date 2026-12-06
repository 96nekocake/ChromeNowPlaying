import { findNowPlaying, loadSettings, buildText, openIntent } from "./shared.js";

// ショートカット(既定: Alt+Shift+N)でそのまま投稿画面を開く
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "post-nowplaying") return;
  const np = await findNowPlaying();
  if (!np) {
    await chrome.action.setBadgeBackgroundColor({ color: "#d33" });
    await chrome.action.setBadgeText({ text: "?" });
    setTimeout(() => chrome.action.setBadgeText({ text: "" }), 2500);
    return;
  }
  const settings = await loadSettings();
  await openIntent(buildText(np, settings), settings);
});
