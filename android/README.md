# Android アプリ（Google Play）

ゲーム本体は https://snag.doitmyself.net/ のものを、Chrome の仕組み（Trusted Web Activity）で全画面に開きます。
ゲームを直した時はサイトを公開するだけで、アプリにもすぐ反映されます。アプリを出し直すのは、アイコン・名前・対象の Android を変える時だけです。

- アプリの ID：`net.doitmyself.snag`（一度ストアに出すと変えられません）
- 権限：インターネット接続だけ。広告・課金・アクセス解析はありません
- 戻るボタン：遊んでいる間は最初の画面へ、最初の画面ではアプリを終了（`device.js`）
- 圏外：一度開いた後は、端末に置いたファイルで遊べます（`sw.js`）

## ビルド

Android Studio でこの `android` フォルダーを開くか、JDK 17 と Android SDK 36 を入れて次を実行します。

```bash
./gradlew bundleRelease
```

できあがり：`app/build/outputs/bundle/release/app-release.aab`

## 署名の鍵

鍵とパスワードは、絶対にこのリポジトリ（公開）へ入れないでください。`keystore.properties` と `*.jks` は git で無視しています。

```properties
storeFile=/安全な場所/upload.jks
storePassword=…
keyAlias=upload
keyPassword=…
```

鍵をなくすと更新の手続きが必要になるので、別の場所にも控えを置いてください。

## ストアに出す手順

1. Google Play Console に開発者として登録する（有料・本人確認あり）
2. アプリを作り、`app-release.aab` を内部テストに上げる
3. Play Console の「アプリの署名」に出る SHA-256 を `assetlinks.example.json` に入れ、リポジトリの一番上の `.well-known/assetlinks.json` に置いて公開する。これがないと、画面の上に URL 欄が出たままになる
4. 内部テストの端末で、URL 欄が出ないこと、戻るボタン、音、圏外での起動を確かめる
5. ストアの説明文・画像（アイコン 512×512、フィーチャー画像 1024×500、スクリーンショット）、対象年齢、データ セーフティ、プライバシーポリシー（https://snag.doitmyself.net/info/privacy.html）を入れる
   - 文章・画像・質問への答えの案は [store/](store/)（[listing-ja.md](store/listing-ja.md)、[listing-en.md](store/listing-en.md)）にそろえてある
6. 新しい個人アカウントでは、製品版の前に、決められた人数・日数のクローズド テストが求められる。条件は Play Console の表示に従う

出し直す時は `gradle.properties` の `appVersionCode` を 1 上げます。表示される版番号は `../index.html` の `data-version` から自動で入ります。
