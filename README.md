# ChromeNowPlaying

Chromeで再生中の曲を `#NowPlaying` としてX(旧Twitter)の投稿画面に入れる拡張機能です。
投稿ボタンは自分で押す方式なので、APIキーやXへのログイン連携はいりません。

## できること

- 再生中の曲名・アーティスト・ジャケット画像をポップアップに表示
- テンプレートから投稿文を作り、Xの投稿画面を開く(文字数カウント付き、Ctrl+Enterでも開ける)
- ショートカット `Alt+Shift+N` で、ポップアップを開かずに直接投稿画面へ
- 曲名から `(Official Video)` や `【MV】` などを自動で外す
- YouTube / YouTube Music のURLは `?v=` だけ残して短く
- ジャケット画像を投稿画面を開くときにクリップボードへコピー(投稿画面で Ctrl+V で貼り付け)。ポップアップのジャケットをクリックしてもコピーできます
- ローカルIP・localhost・`.local` などのURLは投稿文に入れない(Navidrome / Jellyfin など自宅サーバーで聴いているとき用)

## 対応サイト

ページの Media Session(OSのメディア操作に出る曲情報)を読むので、以下のサイトはタブがバックグラウンドでも拾えます。

YouTube Music / YouTube / Spotify Web / SoundCloud / Apple Music Web / Amazon Music / ニコニコ動画 / Deezer / TIDAL / Bandcamp

それ以外のサイトでも、そのタブを開いた状態でアイコンを押せば(Media Sessionに対応していれば)読み取れます。

## インストール

1. このリポジトリをダウンロード(Code → Download ZIP を展開、または `git clone`)
2. Chromeで `chrome://extensions` を開く
3. 右上の「デベロッパーモード」をオン
4. 「パッケージ化されていない拡張機能を読み込む」でこのフォルダを選ぶ

## 設定

拡張機能アイコン → ポップアップ下の「設定」から変更できます。

| 置き換え | 中身 |
| --- | --- |
| `{title}` | 曲名 |
| `{artist}` | アーティスト |
| `{album}` | アルバム |
| `{url}` | 曲のURL |
| `{site}` | サービス名(YouTube Music など) |

既定のテンプレート:

```
#NowPlaying {title} / {artist}
{url}
```

## 注意

- Spotify Web はアドレスバーに再生中の曲URLが出ないことが多いため、`{url}` は空になります。
- Webインテントの仕様でジャケットを自動添付はできないため、クリップボード経由で貼り付ける方式です。
- YouTube・ニコニコ動画などの動画サイトではジャケットは使いません。
- ショートカットキーから開いたときはジャケットはコピーされません(バックグラウンドからはクリップボードに書けないため)。
