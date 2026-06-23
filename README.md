# Eagle Folder API Bridge

Ebook Server から Eagle プラグイン API を使って、アイテムの所属フォルダを変更するための常駐プラグインです。

## 仕組み

Eagle の通常 HTTP API では、既存アイテムの `folders` 更新が安定して使えない場合があります。
このプラグインは Eagle 内で動作し、Ebook Server のジョブキューをポーリングして、Eagle プラグイン API で `item.folders` を更新して `item.save()` します。

## 使い方

1. このフォルダを Eagle のプラグインとして読み込みます。
2. Ebook Server を起動します。
   ```sh
   cd /Users/koheikato/Mydrive/02/ebook_server_public
   python3 app.py --profile mac --host 0.0.0.0 --port 8000
   ```
3. Eagle 側でプラグインを表示し、Server が `http://localhost:8000` になっていることを確認します。

## サーバー API

```http
POST /api/eagle/item/folders
Content-Type: application/json

{
  "library": "illust",
  "book": "ITEM_ID.info",
  "mode": "add",
  "folders": ["親/子"]
}
```

`mode` は `set`, `add`, `remove` が使えます。

フォルダIDで指定する場合:

```json
{
  "library": "illust",
  "book": "ITEM_ID.info",
  "mode": "set",
  "folderIds": ["FOLDER_ID"]
}
```

