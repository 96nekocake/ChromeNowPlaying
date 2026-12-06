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
  stripTags: true, // (Official Video) や 【MV】 などを曲名から外す
  copyArtwork: true // 投稿画面を開くときにジャケットをクリップボードへコピー
};

// 動画サイトはジャケットを扱わない(サムネイルは曲のアートではないため)
const NO_ARTWORK_HOSTS = ["www.youtube.com", "m.youtube.com", "www.nicovideo.jp", "sp.nicovideo.jp"];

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
  // 一番大きいジャケットを選ぶ(sizes が無ければ最後のもの)
  let artwork = "";
  if (md && md.artwork && md.artwork.length) {
    let best = null;
    let bestArea = -1;
    for (const a of md.artwork) {
      const m = /(\d+)x(\d+)/.exec(a.sizes || "");
      const area = m ? Number(m[1]) * Number(m[2]) : 0;
      if (area >= bestArea) {
        best = a;
        bestArea = area;
      }
    }
    try {
      artwork = best && best.src ? new URL(best.src, location.href).href : "";
    } catch {
      artwork = "";
    }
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
    const r = res.result;
    return {
      ...r,
      artwork: normalizeArtwork(r.artwork, r.url),
      tabId: tab.id,
      audible: !!tab.audible,
      active: !!tab.active
    };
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

function normalizeArtwork(art, pageUrl) {
  if (!art) return "";
  try {
    if (NO_ARTWORK_HOSTS.includes(new URL(pageUrl).hostname)) return "";
    const u = new URL(art);
    // YouTube Music のジャケットは小さいサイズ指定が付いているので大きくする
    if (u.hostname === "lh3.googleusercontent.com" || u.hostname === "yt3.ggpht.com") {
      return art.replace(/=w\d+-h\d+[^/]*$/, "=w544-h544-l90-rj");
    }
    return art;
  } catch {
    return "";
  }
}

// ローカル/プライベートなアドレスか(共有しても他人が開けないURL)
export function isLocalHost(hostname) {
  const h = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".lan") || h.endsWith(".home.arpa")) {
    return true;
  }
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127) // CGNAT / Tailscale
    );
  }
  if (h.includes(":")) {
    return h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80");
  }
  return false;
}

// 共有用のURLを整える(余計なパラメータを外す)
export function cleanUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return "";
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "";
  if (isLocalHost(u.hostname)) return "";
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

// ページ側で画像を取得して data URL で返す(ローカルサーバーの画像など、拡張から直接取れない場合用)
async function fetchInPage(src) {
  const res = await fetch(src, { credentials: "include" });
  if (!res.ok) throw new Error(String(res.status));
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

async function getArtworkBlob(np) {
  try {
    const res = await fetch(np.artwork);
    if (res.ok) return await res.blob();
  } catch {
    // 拡張に権限のないホスト → ページ側で取る
  }
  const [r] = await chrome.scripting.executeScript({
    target: { tabId: np.tabId },
    func: fetchInPage,
    args: [np.artwork]
  });
  if (!r || !r.result) throw new Error("artwork fetch failed");
  return await (await fetch(r.result)).blob();
}

// ジャケットをPNGにしてクリップボードへ(クリップボードはPNGしか受け付けない)
export async function copyArtwork(np) {
  if (!np || !np.artwork) return false;
  const blob = await getArtworkBlob(np);
  const bmp = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bmp.width, bmp.height);
  canvas.getContext("2d").drawImage(bmp, 0, 0);
  const png = await canvas.convertToBlob({ type: "image/png" });
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
  return true;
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
