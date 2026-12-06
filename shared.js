// popup と background の両方から使う共通処理

export const MUSIC_URLS = [
  "https://music.youtube.com/*",
  "https://www.youtube.com/*",
  "https://open.spotify.com/*",
  "https://soundcloud.com/*",
  "https://music.apple.com/*",
  "https://music.amazon.co.jp/*",
  "https://music.amazon.com/*",
  "https://www.nicovideo.jp/*",
  "https://www.deezer.com/*",
  "https://tidal.com/*",
  "https://listen.tidal.com/*",
  "https://*.bandcamp.com/*"
];

export const DEFAULT_SETTINGS = {
  template: "#NowPlaying {title} / {artist}\n{url}",
  openMode: "window", // "window" | "tab"
  stripTags: true // (Official Video) や 【MV】 などを曲名から外す
};

export async function loadSettings() {
  const s = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...s };
}

export async function saveSettings(settings) {
  await chrome.storage.sync.set(settings);
}

// ページ側(MAIN world)で実行される関数。外の変数は参照できない。
function readMediaSession() {
  const ms = navigator.mediaSession;
  const md = ms && ms.metadata;
  const els = Array.from(document.querySelectorAll("video, audio"));
  const mediaPlaying = els.some((m) => !m.paused && !m.ended && m.readyState > 2);
  let artwork = "";
  if (md && md.artwork && md.artwork.length) {
    artwork = md.artwork[md.artwork.length - 1].src || "";
  }
  return {
    title: (md && md.title) || "",
    artist: (md && md.artist) || "",
    album: (md && md.album) || "",
    artwork,
    state: (ms && ms.playbackState) || "none",
    mediaPlaying,
    pageTitle: document.title,
    url: location.href
  };
}

async function readTab(tab) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      func: readMediaSession
    });
    if (!res || !res.result || !res.result.title) return null;
    return { ...res.result, tabId: tab.id, audible: !!tab.audible, active: !!tab.active };
  } catch {
    return null; // 権限のないタブ(chrome:// など)は無視
  }
}

// 再生中っぽいタブを探して一番それらしいものを返す
export async function findNowPlaying() {
  const [activeTabs, musicTabs] = await Promise.all([
    chrome.tabs.query({ active: true, lastFocusedWindow: true }),
    chrome.tabs.query({ url: MUSIC_URLS })
  ]);
  const seen = new Set();
  const tabs = [...activeTabs, ...musicTabs].filter((t) => {
    if (!t || t.id == null || seen.has(t.id)) return false;
    seen.add(t.id);
    return true;
  });

  const results = (await Promise.all(tabs.map(readTab))).filter(Boolean);
  if (!results.length) return null;

  const score = (r) =>
    (r.state === "playing" || r.mediaPlaying ? 4 : 0) + (r.audible ? 2 : 0) + (r.active ? 1 : 0);
  results.sort((a, b) => score(b) - score(a));
  return results[0];
}

const TAG_RE =
  /\s*[(\[（【「]\s*[^)\]）】」]*?(official|music\s*video|lyric|audio|visualizer|\bmv\b|\bpv\b|公式|ミュージックビデオ)[^)\]）】」]*[)\]）】」]/gi;

export function cleanTitle(title) {
  return title.replace(TAG_RE, "").replace(/\s{2,}/g, " ").trim();
}

// 共有用のURLを整える(余計なパラメータを外す)
export function cleanUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return "";
  }
  const host = u.hostname;
  if (host === "music.youtube.com" || host === "www.youtube.com") {
    const v = u.searchParams.get("v");
    return v ? `https://${host}/watch?v=${v}` : "";
  }
  if (host === "open.spotify.com") {
    // Spotify Web は再生中の曲URLがアドレスバーに出ないことが多い
    return /^\/(intl-[a-z]+\/)?track\//.test(u.pathname) ? `https://open.spotify.com${u.pathname}` : "";
  }
  u.hash = "";
  return u.toString();
}

export function siteName(raw) {
  try {
    const h = new URL(raw).hostname;
    if (h === "music.youtube.com") return "YouTube Music";
    if (h.endsWith("youtube.com")) return "YouTube";
    if (h.endsWith("spotify.com")) return "Spotify";
    if (h.endsWith("soundcloud.com")) return "SoundCloud";
    if (h === "music.apple.com") return "Apple Music";
    if (h.startsWith("music.amazon")) return "Amazon Music";
    if (h.endsWith("nicovideo.jp")) return "ニコニコ動画";
    if (h.endsWith("bandcamp.com")) return "Bandcamp";
    return h;
  } catch {
    return "";
  }
}

export function buildText(np, settings) {
  const title = settings.stripTags ? cleanTitle(np.title) : np.title;
  const vars = {
    title,
    artist: np.artist,
    album: np.album,
    url: cleanUrl(np.url),
    site: siteName(np.url)
  };
  const filled = settings.template.replace(/\{(title|artist|album|url|site)\}/g, (_, k) => vars[k] || "");
  // 空の値でできた「 / 」や空行を片付ける
  return filled
    .split("\n")
    .map((line) => line.replace(/\s*\/\s*$/, "").replace(/^\s*\/\s*/, "").replace(/[ \t]{2,}/g, " ").trim())
    .filter((line, i, arr) => line || (i > 0 && arr[i - 1]))
    .join("\n")
    .trim();
}

// Xの文字数カウント(全角は2、URLは23として数える。上限280)
export function xLength(text) {
  const withoutUrls = text.replace(/https?:\/\/\S+/g, "");
  const urlCount = (text.match(/https?:\/\/\S+/g) || []).length;
  let n = urlCount * 23;
  for (const ch of withoutUrls) {
    const c = ch.codePointAt(0);
    const light =
      (c >= 0 && c <= 4351) || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247);
    n += light ? 1 : 2;
  }
  return n;
}

export function intentUrl(text) {
  return "https://x.com/intent/tweet?text=" + encodeURIComponent(text);
}

export async function openIntent(text, settings) {
  const url = intentUrl(text);
  if (settings.openMode === "tab") {
    await chrome.tabs.create({ url });
  } else {
    await chrome.windows.create({ url, type: "popup", width: 620, height: 560 });
  }
}
