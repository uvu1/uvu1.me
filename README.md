# uvu1.me

Astroで個人サイトと配信用の静的ファイルを生成し、Cloudflare Workerで検索、拍手、近況を提供します。

## 開発

```sh
git submodule update --init --recursive
mise install
mise exec -- bun install --frozen-lockfile
mise exec -- bun run dev
```

公開記事は `uvu1/articles` の `articles/<slug>.md` が原稿です。サイトのCIは固定したgitlinkでビルドします。公開ワークフローは main の変更、手動実行、記事更新通知を受けて記事のリビジョンを選びます。記事フィールド・画像パス・通知名の共通定義は記事リポジトリの `publication.json` にあります。

```sh
mise exec -- bun run ci
mise exec -- wrangler deploy --dry-run
```

`bun run dev` はローカルD1にマイグレーションを適用し、AstroとWranglerを起動します。いいねのデータは `.wrangler/state` に保存します。開発環境のNowは公開サイトの `/api/now` を読み取り、Spotifyのジャケットが応答に含まれていないときはSpotifyのoEmbedから取得します。停止するときは `Ctrl+C` を押します。

## 記事の編集

記事リポジトリの `articles/<slug>.md` を編集します。画像の配置とZenn・Qiitaの操作は、[記事リポジトリの手順](src/content/articles/README.md)を参照してください。

## 記事サムネイルと作品画像

公開記事から1200×630のPNGをビルド時に生成します。タイトル・公開日・タグを日本語フォントで描画し、記事IDから配色と波紋の位置を決めます。記事一覧・RSS・SNSカードは同じ画像を参照します。記事を追加する際の画像作成作業は不要です。

Top Repo は作品原稿の `topRepoOrder` の昇順に表示し、画像は `public/projects/<作品ID>.webp` から読み込みます。その他の作品は画像不要で、既存の掲載順に並びます。

## プレビューと本番切替

別名Worker `uvu1-me-renewal-preview` は専用D1と独立した `LIKE_COOKIE_SECRET` を使います。AIと3サービスのSecrets StoreバインディングはWranglerに定義しています。プレビューはビルド時にrobots.txtとX-Robots-Tagを付けて索引登録を抑制します。

```sh
mise exec -- bun run preview:build
mise exec -- bun run worker:preview deploy --dry-run
mise exec -- bun run worker:preview d1 migrations apply DB --remote
mise exec -- bun run worker:preview deploy
```

本番切替は次の順序で行います。

1. 公開済みの記事コミットをサイトのgitlinkに記録する。新版UIの別作業ブランチを統合する。
2. プレビューでTop Repoの画像と全作品のリンク、RSS、記事のSNS画像、共有拍手の加算・取消、意味検索、Nowの取得時刻の進行を確認する。
3. 切替直前に `mise exec -- wrangler deployments list --name uvu1-me` と `mise exec -- wrangler d1 time-travel info DB` で、旧版のVersion IDとD1の復元点を記録する。GitHubのproduction環境の承認者・Cloudflareの既存権限も確認する。
4. 本番では既存D1の拍手・クライアント・レート制限テーブル、署名済みCookieの形式と `LIKE_COOKIE_SECRET` を維持する。新しく追加するテーブルは `now_snapshots` のみ。CIに通ったmainを既存のDeployワークフローで公開する。
5. 本番URLで表示・API・Cron更新を再確認する。障害時はDeployワークフローの後続実行を止め、記録したVersion IDを指定して `mise exec -- wrangler rollback <VERSION_ID> --name uvu1-me` を実行する。旧版は追加の近況テーブルを参照しない。D1の復元は切替後の拍手も巻き戻すため、データ破損を確認した場合だけ別途判断する。
