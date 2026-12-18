# ばねの伸び 実験シート

おもりの質量とばねの伸びの実験結果を、先生と生徒で共有するページです。

- 先生：Google でログイン →「新しい授業を作る」→ 6文字の授業コードと生徒用リンクが出ます
- 生徒：リンクを開くか、トップで授業コードを入れるだけ（ログイン不要）
- 先生が変えた設定（おもりの値・軸・グラフの種類・締め切りなど）は生徒の画面にすぐ反映されます
- グラフの種類：「自動で描く」（点と直線が自動）／「生徒が手で引く」（点は自動、直線はペンと定規で）

ビルド不要の静的サイトです（`index.html` / `app.js` / `firebase-config.js`）。

## Firebase の準備（最初の一回）

1. Firebase コンソールで「ウェブアプリ」を追加し、表示された `firebaseConfig` を `firebase-config.js` に貼る
2. Authentication →「ログイン方法」で **Google** と **匿名** を有効にする
3. Authentication →「設定」→「承認済みドメイン」に Vercel のドメイン（例：`xxxx.vercel.app`）を追加する
4. Firestore Database を作成し、「ルール」に `firestore.rules` の中身を貼って公開する

## Vercel

GitHub のリポジトリを Vercel で Import するだけです（Framework Preset は「Other」、ビルドコマンドなし）。
