# uvu1.me

Astroで個人サイトと配信用の静的ファイルを生成し、Cloudflare Workerで検索、拍手、近況を提供します。

## 開発

```sh
git submodule update --init --recursive
mise install
mise exec -- bun install --frozen-lockfile
mise exec -- bun run dev
```

公開記事は `uvu1/articles` の `articles/<slug>.md` が原稿です。サイトのCIは固定したgitlinkでビルドします。公開ワークフローはmainの変更、手動実行、articles-updated通知を受けて記事mainを同期します。

```sh
mise exec -- bun run ci
mise exec -- wrangler deploy --dry-run
```

開発時にAPIも使う場合はビルド後、ローカルD1にマイグレーションを適用してWranglerを起動します。Astro devは /api を 127.0.0.1:8787 へ転送します。

## 記事の編集

`cms/` は `cms.uvu1.me` 専用の Workers Static Assets プロジェクトです。Sveltia CMS を起動し、GitHub ログインで `uvu1/articles` を編集します。認証は同じWorkerの [Sveltia CMS Authenticator](https://github.com/sveltia/sveltia-cms-auth/tree/e62e76ae5ca4dd28e751607b331bb47bb1feddfe) が処理します。GitHub App の Callback URL は `https://cms.uvu1.me/callback`、インストール先は `uvu1/articles`、Contents と Pull requests は Read and write に設定します。Client ID と Client secret は専用Worker `uvu1-articles-cms` のSecrets `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET` に登録します。下書き保存で記事専用のPRが作られ、公開操作でmainにマージされます。

```sh
cd cms
mise exec -- bun install --frozen-lockfile
mise exec -- bun run dev
# 配布物を検証する
mise exec -- bun run build
mise exec -- wrangler deploy --dry-run
```

初回の切り替えではObsidian側の同期workflow撤去を先に反映します。次に両形式を読めるサイトを先行配備し、記事リポジトリの変更とgitlink更新、CMSの配備を行います。Zenn・Qiitaの操作は記事リポジトリのREADMEを参照してください。

## 記事サムネイルと作品画像

公開記事から1200×630のPNGをビルド時に生成します。タイトル・公開日・タグを日本語フォントで描画し、記事IDから配色と波紋の位置を決めます。記事一覧・RSS・SNSカードは同じ画像を参照します。記事を追加する際の画像作成作業は不要です。

Top Repo は作品原稿の `topRepoOrder` の昇順に表示し、画像は `public/projects/<作品ID>.webp` から読み込みます。その他の作品は画像不要で、既存の掲載順に並びます。

## プレビューと本番切替

別名Worker `uvu1-me-renewal-preview` は専用D1と独立した `LIKE_COOKIE_SECRET` を使います。AIと3サービスのSecrets StoreバインディングはWranglerに定義しています。プレビューはビルド時にrobots.txtとX-Robots-Tagを付けて索引登録を抑制します。

```sh
mise exec -- bun run preview:build
mise exec -- wrangler deploy --env preview --dry-run
mise exec -- wrangler d1 migrations apply DB --env preview --remote
mise exec -- wrangler deploy --env preview
```

本番切替は次の順序で行います。

1. 公開済みの記事コミットをサイトのgitlinkに記録する。新版UIの別作業ブランチを統合する。
2. プレビューでTop Repoの画像と全作品のリンク、RSS、記事のSNS画像、共有拍手の加算・取消、意味検索、Nowの取得時刻の進行を確認する。
3. 切替直前に `mise exec -- wrangler deployments list --name uvu1-me` と `mise exec -- wrangler d1 time-travel info DB` で、旧版のVersion IDとD1の復元点を記録する。GitHubのproduction環境の承認者・Cloudflareの既存権限も確認する。
4. 本番では既存D1の拍手・クライアント・レート制限テーブル、署名済みCookieの形式と `LIKE_COOKIE_SECRET` を維持する。新しく追加するテーブルは `now_snapshots` のみ。CIに通ったmainを既存のDeployワークフローで公開する。
5. 本番URLで表示・API・Cron更新を再確認する。障害時はDeployワークフローの後続実行を止め、記録したVersion IDを指定して `mise exec -- wrangler rollback <VERSION_ID> --name uvu1-me` を実行する。旧版は追加の近況テーブルを参照しない。D1の復元は切替後の拍手も巻き戻すため、データ破損を確認した場合だけ別途判断する。
