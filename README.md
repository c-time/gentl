# Gentl - WEB制作専用HTMLジェネレータ

Gentlは、**WEB制作専用に特化したシンプルなHTMLジェネレータ**です。
HTMLにデータをバインドし、共通ソースをインポートすることで、保守性と安全性を担保したHTML生成を行います。

## コンセプト

### 🎯 ジェネレートに特化

データをHTMLに変換する以外の機能を、あえて排除しています。
Gentlに渡されるデータは、整形済みである必要があります。
これにより、**ビジネスロジックをHTMLに持ち込まない**ことで、デバッグのしやすさとセキュリティを担保します。

### 🛡️ HTMLに破壊的な構造変化をさせない

`<template>`タグから中身を展開するというスタンスでいることで、PHPやその他の言語のように、DOM構造を破壊するコードが書けないようになっています。

また、templateの中身は、成果物として**HTMLに残存**させるため、生成後のHTMLをまたテンプレートとして再利用できます。
担当者や制作会社が変わりやすいウェブ制作の現場において、ジェネレートの定義がブラックボックス化したり、担当者への継承ミスを防ぎます。

### ⚡ ブラウザでのダイナミック使用も可能

コンテンツをローカル開発やサーバーで静的に生成するか、ブラウザでダイナミックに読み込むか、どちらでも使用することができます。

## 特徴

- **🪶 軽量**: 依存関係ゼロのコアシステム
- **🔧 完全環境非依存**: 全ての環境でDOM環境を外部注入
- **🔄 柔軟なDOM環境**: JSDOM、Happy DOM、ブラウザ環境など任意のDOM環境に対応
- **📦 テンプレート再利用性**: 生成後のHTMLも再びテンプレートとして使用可能
- **🛡️ セキュリティ重視**: ビジネスロジック分離でセキュアなHTML生成

## インストール

```bash
npm install @c-time/gentl
```

使用する環境に応じて、DOM環境ライブラリも併せてインストールしてください：

```bash
# JSDOMを使用する場合
npm install --save-dev jsdom

# Happy DOMを使用する場合
npm install --save-dev happy-dom

# ブラウザ環境では追加インストールは不要（グローバルのDOM APIを使用）
```

## 使用方法

Gentlは整形済みデータとHTMLテンプレートを組み合わせてHTML生成を行います。
`<template data-gen-scope="">`内に定義されたテンプレートが展開され、元のテンプレートタグも保持されます。

### ブラウザ環境

```javascript
import { process } from '@c-time/gentl';

// ブラウザ環境用のDOM環境クラス
class BrowserDOMEnvironment {
  constructor() {
    this.window = {
      DOMParser: DOMParser,
      document: window.document,
    };
  }
}

const result = process(
  {
    html: '<template data-gen-scope=""><div data-gen-text="name">Default</div></template>',
    data: { name: 'Hello World' }
  },
  {
    rootParserType: 'childElement',
    domEnvironment: BrowserDOMEnvironment  // ← ブラウザ環境も注入
  }
);

console.log(result.html);
```

### Node.js環境

Node.js環境では、DOM環境ライブラリを明示的に注入する必要があります：

#### JSDOMを使用する場合

```javascript
import { process } from '@c-time/gentl';
import { JSDOM } from 'jsdom';

const result = process(
  {
    html: '<template data-gen-scope=""><div data-gen-text="name">Default</div></template>',
    data: { name: 'Hello World' }
  },
  {
    rootParserType: 'childElement',
    domEnvironment: JSDOM  // ← JSDOM を注入
  }
);

console.log(result.html);
```

#### Happy DOMを使用する場合

```javascript
import { process } from '@c-time/gentl';
import { Window } from 'happy-dom';

// Happy DOM用のラッパークラス
class HappyDOMEnvironment {
  constructor() {
    this.window = new Window();
  }
  // 任意の破棄フック（後述）。process() 完了時に呼ばれ、Window のタイマー等を解放する。
  async dispose() {
    await this.window.happyDOM?.close();
  }
}

const result = await process(
  {
    html: '<template data-gen-scope=""><div data-gen-text="name">Default</div></template>',
    data: { name: 'Hello World' }
  },
  {
    rootParserType: 'childElement',
    domEnvironment: HappyDOMEnvironment  // ← Happy DOM を注入
  }
);

console.log(result.html);
```

### DOM 環境のライフサイクルと破棄（メモリ管理）

`process()` は受け取った `domEnvironment` を **1 回の呼び出しにつき 1 インスタンスだけ生成し、ページ内の全パース（`data-gen-include` / `data-gen-repeat` / ネストした `data-gen-scope`）で使い回します**。これにより 1 ページのレンダリングで生成される DOM 環境の数は要素数に依らず一定（O(1)/page）になります。

DOM 環境クラスに任意の `dispose()`（または `[Symbol.asyncDispose]()`）を実装すると、`process()` が **出力 HTML を生成し終えた後に自動で呼び出して**環境を破棄します。happy-dom の `Window` はタイマー等のグローバル資源を保持し参照を切っても GC されにくいため、大量ページ／長い一覧 `data-gen-repeat` を扱う場合は `dispose()` で `window.happyDOM.close()` を呼んで明示的に破棄することを推奨します（実装しない場合も動作しますが、メモリが解放されにくくなります）。

```javascript
class HappyDOMEnvironment {
  constructor() {
    this.window = new Window();
  }
  // dispose は省略可能・非同期可。実装すると process() 完了時に await されて呼ばれる。
  async dispose() {
    await this.window.happyDOM?.close();
  }
}
```

> 破棄処理が失敗しても `process()` の結果や本処理の例外は隠されません（`logger` 指定時は warn ログを出力します）。JSDOM を直接注入する場合など `dispose` 未実装の環境はそのまま動作します（破棄は no-op）。

## 属性の組み合わせ

### 複数属性の使用

複数の`data-gen-*`属性を同じ要素に指定できます：

```html
<template data-gen-scope="">
  <div data-gen-if="user.isActive" 
       data-gen-text="user.name" 
       data-gen-attrs="class:user.cssClass">
    デフォルト名
  </div>
</template>
```

### 処理順序

`<template data-gen-scope>` 単位と、その中の要素単位で順序が異なります。

**`<template data-gen-scope>` 単位**（`<template>` 1 つにつき）:

1. **data-gen-if**: 偽ならこの `<template>` を丸ごとスキップ（中身は評価されない）
2. **data-gen-comment**: 付いていればスキップ
3. **data-gen-include**: 付いていれば外部コンテンツを取り込んで描画し、ここで終わる（同じ `<template>` の `data-gen-repeat` は使われない）
4. **data-gen-repeat**: `data-gen-repeat-name` の有無と、対象が配列かを確認し（描画できなければ警告してスキップ）、配列の要素ごとに下の「要素単位」の処理を行う（`data-gen-repeat` が無ければ 1 回だけ行う）

**要素単位**（`<template>` の中身。繰り返しなら 1 件ごと。`data-gen-include` で取り込んだ中身も 2.〜7. の順）:

1. **data-gen-comment**: その要素を削除
2. **入れ子の `<template data-gen-scope>`**: 展開する（上の「`<template>` 単位」の処理を再帰的に行う）
3. **data-gen-text**: テキストコンテンツの設定
4. **data-gen-html**: HTMLコンテンツの設定
5. **data-gen-json**: JSONコンテンツの設定
6. **data-gen-attrs**: 属性の動的設定
7. **data-gen-if**: 偽ならその要素を削除

> ⚠️ **要素の `data-gen-if` は最後に評価されます。** 偽になる要素の中にある入れ子の `<template>` も、先に（2. で）展開されます。
> そのため、中の `data-gen-repeat` の対象が未定義などで描画できないと、要素が最終的に削除される場合でも警告が出ます。
> 値が無いときに中身を評価させたくない場合は、要素ではなく `<template>` に `data-gen-if` を付けてください（`<template>` の if は中身より先に評価されます）。
>
> ```html
> <!-- tags が無い・空なら中身を評価しない（警告も出ない） -->
> <template data-gen-scope="" data-gen-if="tags">
>   <div class="tags">
>     <template data-gen-scope="" data-gen-repeat="tags" data-gen-repeat-name="tag">
>       <span data-gen-text="tag">タグ</span>
>     </template>
>   </div>
> </template>
> ```

### 属性の継承

`data-gen-repeat`使用時、繰り返し要素内では以下が利用可能：

```html
<template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item">
  <div>
    <!-- item.* でアクセス可能 -->
    <span data-gen-text="item.name">名前</span>
    <!-- 外側のデータにもアクセス可能 -->
    <span data-gen-text="globalTitle">タイトル</span>
  </div>
</template>
```

データ:
```javascript
{
  globalTitle: "商品一覧",
  items: [
    { name: "商品A" },
    { name: "商品B" }
  ]
}
```

## 🔍 デバッグ・ログ機能

Gentlは実行時の詳細な情報を提供するログ機能を搭載しています。

### Logger設定

```javascript
import { process } from '@c-time/gentl';

const customLogger = (entry) => {
  console.log(`[${entry.level.toUpperCase()}] ${entry.message}`);
  if (entry.context) {
    console.log('詳細:', entry.context);
  }
};

const result = await process(
  { html, data, includeIo },
  { 
    domEnvironment: JSDOM,
    logger: customLogger 
  }
);
```

### ログエントリの種類

| レベル | 説明 | 発生条件 |
|--------|------|----------|
| `warn` | データ参照エラー（`Data reference error`） | 存在しないプロパティを参照した場合（途中の値が `undefined` または `null`） |
| `warn` | 繰り返しのスキップ（`Repeat skipped: ...`） | `data-gen-repeat-name` が無い・空の場合、`data-gen-repeat` の対象が配列でない場合 |
| `error` | I/Oエラー | `includeIo`関数でエラーが発生した場合 |

`logger` を指定しない場合、`warn` は `console.warn` に出力されます。

### エラー処理の動作

- **データ参照エラー**: 処理継続、該当要素は空文字として扱われる（`user.name` の `user` が `undefined` でも `null` でも同じ。`data-gen-if` では偽、`data-gen-attrs` では属性を削除）
- **繰り返しのスキップ**: `data-gen-repeat-name` が無い・空のとき、または `data-gen-repeat` の対象が配列でない（`undefined`・`null`・文字列・数値・オブジェクト）とき、例外にはせず**その `<template>` を 0 件として扱い何も描画しない**。警告を 1 件出して他の部分の処理を続ける。空配列 `[]` は警告なしで 0 件
- **I/Oエラー**: 処理継続、該当要素はスキップされる

> 繰り返しの失敗を例外にしたい（従来の挙動に戻したい）場合は、オプション `strictRepeat: true` を指定します。
> このとき `data-gen-repeat-name` が無ければ `data-gen-repeat depend data-gen-repeat-name`、
> 対象が配列でなければ `"<repeat-name>" is not array at data-gen-repeat` の例外が `process()` から投げられます。

```javascript
// データ参照エラーの例
const result = await process({
  html: '<template data-gen-scope=""><div data-gen-text="missing.property">Default</div></template>',
  data: {} // missing プロパティが存在しない
}, { logger: console.log });
// ログ: [WARN] Data reference error
// 結果: <div>Default</div> → <div></div> (空文字)
```

## よくある使用パターン

### 🎯 **リスト表示**

```html
<template data-gen-scope="" data-gen-repeat="products" data-gen-repeat-name="product">
  <div class="product-card">
    <img data-gen-attrs="src:product.image,alt:product.name" src="placeholder.jpg">
    <h3 data-gen-text="product.name">商品名</h3>
    <p data-gen-text="product.price">価格</p>
    <span data-gen-if="product.inStock" class="in-stock">在庫あり</span>
    <span data-gen-if="product.isNew" class="new-badge">NEW</span>
  </div>
</template>
```

### 🎯 **ナビゲーション**

```html
<template data-gen-scope="" data-gen-repeat="navItems" data-gen-repeat-name="item">
  <nav>
    <a data-gen-attrs="href:item.url,class:item.active"
       data-gen-text="item.label">
      リンク
    </a>
  </nav>
</template>
```

### 🎯 **条件付きコンテンツ**

```html
<template data-gen-scope="">
  <!-- ログイン状態によって表示を切り替え -->
  <div data-gen-if="user.isLoggedIn">
    <p>こんにちは、<span data-gen-text="user.name">ユーザー</span>さん</p>
    <button data-gen-if="user.isAdmin">管理画面</button>
  </div>
  
  <div data-gen-if="user.isGuest">
    <p>ログインしてください</p>
    <button>ログイン</button>
  </div>
</template>
```

### 🎯 **フォーム生成**

```html
<form>
  <template data-gen-scope="" data-gen-repeat="formFields" data-gen-repeat-name="field">
    <div>
      <label data-gen-text="field.label">ラベル</label>
      <input data-gen-attrs="type:field.type,name:field.name,placeholder:field.placeholder,required:field.required">
      <span data-gen-if="field.error" class="error" data-gen-text="field.error">エラー</span>
    </div>
  </template>
</form>
```

### 🎯 **テーブル生成**

```html
<table>
  <thead>
    <tr>
      <template data-gen-scope="" data-gen-repeat="tableHeaders" data-gen-repeat-name="header">
        <th data-gen-text="header">ヘッダー</th>
      </template>
    </tr>
  </thead>
  <tbody>
    <template data-gen-scope="" data-gen-repeat="tableRows" data-gen-repeat-name="row">
      <tr>
        <template data-gen-scope="" data-gen-repeat="row.cells" data-gen-repeat-name="cell">
          <td data-gen-text="cell">セル</td>
        </template>
      </tr>
    </template>
  </tbody>
</table>
```

### 🎯 **スコープフィルタリング（部分更新）**

大きなページで特定の部分のみを更新したい場合に便利です：

```html
<!-- ページ全体のテンプレート -->
<template data-gen-scope="header navigation">
  <header>
    <h1 data-gen-text="site.title">サイト名</h1>
    <nav>
      <!-- スコープ指定で処理するときは、入れ子の template にも同じスコープ名を付ける -->
      <template data-gen-scope="header navigation" data-gen-repeat="navItems" data-gen-repeat-name="item">
        <a data-gen-attrs="href:item.url" data-gen-text="item.label">リンク</a>
      </template>
    </nav>
  </header>
</template>

<template data-gen-scope="content article">
  <main>
    <h2 data-gen-text="article.title">記事タイトル</h2>
    <div data-gen-html="article.content">記事内容</div>
  </main>
</template>

<template data-gen-scope="sidebar widget">
  <aside>
    <template data-gen-scope="sidebar widget" data-gen-repeat="widgets" data-gen-repeat-name="widget">
      <div>
        <h3 data-gen-text="widget.title">ウィジェット</h3>
        <div data-gen-html="widget.content">コンテンツ</div>
      </div>
    </template>
  </aside>
</template>

<template data-gen-scope="footer">
  <footer data-gen-text="site.copyright">コピーライト</footer>
</template>
```

```javascript
// ナビゲーションのみ更新
const navUpdate = await process({
  html: pageTemplate,
  data: { 
    site: { title: "新サイト名" },
    navItems: [/* 新しいナビ項目 */]
  },
  scope: "navigation"  // navigationスコープのみ処理
});

// 記事コンテンツのみ更新
const articleUpdate = await process({
  html: pageTemplate,
  data: {
    article: {
      title: "新しい記事",
      content: "<p>新しい記事の内容</p>"
    }
  },
  scope: "article"  // articleスコープのみ処理
});

// サイドバーウィジェットのみ更新
const sidebarUpdate = await process({
  html: pageTemplate,
  data: {
    widgets: [/* 新しいウィジェット配列 */]
  },
  scope: "widget"  // widgetスコープのみ処理
});
```

**メリット**:
- 🚀 **パフォーマンス**: 必要な部分のみ処理で高速化
- 🎯 **精密制御**: 特定のコンポーネントのみ更新可能
- 🔧 **開発効率**: 部分的なテスト・デバッグが容易

## API

### `process(input, options?)`

#### 引数

- `input: GentlJInput`
  - `html: string` - テンプレートHTML
  - `data: object` - テンプレートデータ
  - `includeIo?: (key: string, baseData?: object) => Promise<string>` - `data-gen-include`用のI/O関数
  - `scope?: string` - 処理対象のスコープを指定（部分的なテンプレート処理が可能）

- `options?: Partial<GentlJOptions>`
  - `rootParserType?: 'htmlDocument' | 'xmlDocument' | 'childElement'` - パーサータイプ（デフォルト: 'htmlDocument'）
    - `'htmlDocument'`: 完全なHTML文書として出力（`&lt;html&gt;&lt;head&gt;&lt;/head&gt;&lt;body&gt;&lt;/body&gt;&lt;/html&gt;`が自動付与）
    - `'childElement'`: 生成された要素のみを出力
  - `deleteTemplateTag?: boolean` - **未実装（非推奨）**。型にだけ定義されていて、指定しても何も起きません（`<template>` タグは常に出力に残ります）。中身だけを消したい場合は `emptyTemplateContent` を使ってください
  - `deleteDataAttributes?: boolean` - **未実装（非推奨）**。型にだけ定義されていて、指定しても何も起きません（`data-gen-*` 属性は `<template>` に残り、生成された要素からは常に取り除かれます）
  - `domEnvironment: DOMEnvironmentConstructor` - DOM環境の注入（必須）
  - `logger?: Logger` - デバッグログ出力関数（オプション）
  - `strictRepeat?: boolean` - `data-gen-repeat` が描画できない（`data-gen-repeat-name` が無い・対象が配列でない）ときに例外を投げるか（デフォルト: false。false では警告してその繰り返しをスキップ）
  - `emptyTemplateContent?: boolean` - 描画の完了後に、gentl のテンプレート（`<template data-gen-scope>`）の中身を空にするか（デフォルト: false）。タグと属性は残ります。**空にした出力は再描画できないため、本番の最終出力専用**です。詳しくは「[本番出力でテンプレートの中身を空にする（emptyTemplateContent）](#本番出力でテンプレートの中身を空にするemptytemplatecontent)」

#### 戻り値

- `GentlJOutput`
  - `html: string` - 生成されたHTML

## テンプレート構文

Gentlの全ての機能は`<template data-gen-scope="">`タグ内で動作し、**元のテンプレートを保持しながら**コンテンツを生成します。

### 基本構造

```html
<template data-gen-scope="">
  <!-- ここにテンプレート内容 -->
</template>
```

生成後：
```html
<template data-gen-scope="">
  <!-- 元のテンプレート内容（保持される） -->
</template>
<!-- 生成されたコンテンツ -->
```

### data-gen-scope（スコープ定義）

**用途**: テンプレートの範囲を定義し、Gentlの処理対象として指定

```html
<template data-gen-scope="">
  <!-- この中だけがGentlの処理対象 -->
</template>
```

**基本特徴**:
- 必須属性：全ての`data-gen-*`は`data-gen-scope`内でのみ有効
- ネスト可能：テンプレート内に別のテンプレートを配置可能
- 値は通常空文字列（`""`）を指定

#### スコープフィルタリング機能

`data-gen-scope`には**スコープ名**を指定でき、処理時に特定のスコープのみを選択的に処理できます。

```html
<!-- 複数のスコープを持つテンプレート -->
<template data-gen-scope="header navigation">
  <nav data-gen-text="title">ナビゲーション</nav>
</template>

<template data-gen-scope="content">
  <main data-gen-text="mainContent">メインコンテンツ</main>
</template>

<template data-gen-scope="footer social">
  <footer data-gen-text="footerText">フッター</footer>
</template>
```

**スコープ指定による部分処理**:
```javascript
// "header"スコープのみ処理
const result = await process({
  html: templateHtml,
  data: { title: "サイトナビ" },
  scope: "header"  // ← スコープを指定
}, { domEnvironment: JSDOM });

// 結果：headerスコープを含むテンプレートのみが処理される
// → "header navigation" スコープのテンプレートが処理される
// → "content", "footer social" スコープは処理されない
```

**スコープフィルタリングの特徴**:
- **スペース区切り対応**: `data-gen-scope="header navigation"`のように複数スコープ指定可能
- **部分マッチ**: `scope="header"`指定時、`"header navigation"`を含むテンプレートも処理される
- **ネスト対応**: ネストしたテンプレートでもスコープフィルタリングが適用される
- **後方互換性**: `scope`未指定の場合は全テンプレートが処理される（従来通り）

**実用例**:
```javascript
// ヘッダーのみ更新
const headerResult = await process({
  html: pageTemplate,
  data: headerData,
  scope: "header"
});

// フッターのみ更新
const footerResult = await process({
  html: pageTemplate,
  data: footerData,
  scope: "footer"
});

// 全体を更新
const fullResult = await process({
  html: pageTemplate,
  data: allData
  // scope未指定で全テンプレート処理
});
```

### data-gen-text（テキスト生成）

**用途**: 要素のテキストコンテンツをデータで置き換える

```html
<template data-gen-scope="">
  <h1 data-gen-text="title">デフォルトタイトル</h1>
  <p data-gen-text="user.name">ゲストユーザー</p>
  <span data-gen-text="count">0</span>個
</template>
```

データ:
```javascript
{
  title: "新着記事一覧",
  user: { name: "田中太郎" },
  count: 5
}
```

結果:
```html
<html><head><template data-gen-scope="">
  <h1 data-gen-text="title">デフォルトタイトル</h1>
  <p data-gen-text="user.name">ゲストユーザー</p>
  <span data-gen-text="count">0</span>個
</template><h1 data-gen-cloned="">新着記事一覧</h1><p data-gen-cloned="">田中太郎</p><span data-gen-cloned="">5</span></head><body></body></html>
```

**注意**: 
- `data-gen-text`は要素内のテキストコンテンツを完全に置き換えるため、「個」のような周辺テキストは削除されます
- HTMLDocument形式で出力されるため、`&lt;html&gt;`、`&lt;head&gt;`、`&lt;body&gt;`タグが自動的に追加されます

周辺テキストを保持したい場合は、別の要素に分けて記述してください：

```html
<template data-gen-scope="">
  <span data-gen-text="count">0</span><span>個</span>
</template>
```

**特徴**:
- ネストしたプロパティにアクセス可能（`user.name`）
- 数値や真偽値も自動で文字列に変換
- 存在しないプロパティは空文字として処理

### data-gen-html（HTML生成）

**用途**: 要素の内部HTMLをデータで置き換える（HTMLタグとして解釈）

```html
<template data-gen-scope="">
  <div data-gen-html="description">デフォルト説明</div>
  <section data-gen-html="article.content">記事がありません</section>
</template>
```

データ:
```javascript
{
  description: "<strong>重要</strong>なお知らせ",
  article: {
    content: "<p>本日は<em>晴天</em>です。</p><ul><li>気温: 25度</li><li>湿度: 60%</li></ul>"
  }
}
```

結果:
```html
<html><head><template data-gen-scope="">
  <div data-gen-html="description">デフォルト説明</div>
  <section data-gen-html="article.content">記事がありません</section>
</template><div data-gen-cloned=""><strong>重要</strong>なお知らせ</div><section data-gen-cloned=""><p>本日は<em>晴天</em>です。</p><ul><li>気温: 25度</li><li>湿度: 60%</li></ul></section></head><body></body></html>
```

**⚠️ 注意事項**:
- HTMLタグが実際に解釈されるため、信頼できるデータのみ使用
- XSS攻撃の可能性があるため、ユーザー入力を直接使用しない
- `data-gen-text`と異なり、HTMLエスケープは行われない

### data-gen-if（条件分岐）

**用途**: 条件に応じて要素の表示/非表示を制御

```html
<template data-gen-scope="">
  <div data-gen-if="user.isLoggedIn" data-gen-text="user.name">ログインしてください</div>
  <button data-gen-if="user.isAdmin">管理者メニュー</button>
  <p data-gen-if="articles.length">記事があります</p>
  <p data-gen-if="isError" data-gen-html="errorMessage">エラーなし</p>
</template>
```

データパターン:
```javascript
// ログイン済みユーザー
{
  user: { isLoggedIn: true, name: "田中太郎", isAdmin: false },
  articles: [{ title: "記事1" }],
  isError: false,
  errorMessage: ""
}
```

結果:
```html
<template data-gen-scope=""><!-- 元のテンプレート --></template>
<div data-gen-cloned="">田中太郎</div>
<!-- 管理者メニューボタンは非表示（isAdmin: false） -->
<p data-gen-cloned="">記事があります</p>
<!-- エラーメッセージは非表示（isError: false） -->
```

**真偽値判定**:
- `true`: 要素を生成
- `false`, `undefined`, `null`, `0`, `""`, `[]`: 要素を生成しない
- 配列の場合: `length > 0` で判定（空配列 `[]` は偽）
- オブジェクトの場合: 存在すれば `true`（空オブジェクト `{}` も `true`）
- 文字列の場合: 空文字 `""` のみ偽（`"false"`・`"0"` は `true`）
- `items.length` のように `length` も参照できる（`0` は偽）。途中の値が `undefined`・`null` の場合は偽（データ参照の警告が出る）

**テンプレートレベルの条件分岐**:
```html
<template data-gen-scope="" data-gen-if="showSection">
  <h2>条件付きセクション</h2>
  <p>このセクション全体が条件によって表示される</p>
</template>
```

`<template>` の `data-gen-if` は中身より先に評価され、偽なら中身を一切評価しません。一方、要素の `data-gen-if` は中身（入れ子の `<template>` を含む）を処理した後に評価されます（「[処理順序](#処理順序)」参照）。

**0 件なら見出しごと出さない**:
```html
<template data-gen-scope="" data-gen-if="relatedItems">
  <section>
    <h2>関連記事</h2>
    <ul>
      <template data-gen-scope="" data-gen-repeat="relatedItems" data-gen-repeat-name="item">
        <li data-gen-text="item.title">関連記事タイトル</li>
      </template>
    </ul>
  </section>
</template>
```
`relatedItems` が未定義・`null`・空配列のとき、見出しを含むセクション全体が出力されません。

### data-gen-repeat（繰り返し）

**用途**: 配列データの各要素に対して要素を繰り返し生成

**基本構文**: `<template>`タグに`data-gen-repeat`と`data-gen-repeat-name`を**必ずペアで使用**

⚠️ **重要**: 
- `data-gen-repeat`と`data-gen-repeat-name`は`<template>`タグにのみ設定できます
- `data-gen-repeat-name`は必須です。指定されていない場合、繰り返し処理は実行されません（警告を出してスキップ）
- 対象が配列でない（`undefined`・`null`・文字列・オブジェクト等）場合も、繰り返し処理は実行されません（警告を出してスキップ）

```html
<template data-gen-scope="" data-gen-repeat="articles" data-gen-repeat-name="article">
  <div class="article-card">
    <h3 data-gen-text="article.title">タイトル</h3>
    <p data-gen-text="article.excerpt">要約</p>
    <small data-gen-text="article.author">著者</small>
    <span data-gen-if="article.isPremium">🌟 プレミアム</span>
  </div>
</template>
```

データ:
```javascript
{
  articles: [
    { title: "記事1", excerpt: "最初の記事です", author: "田中", isPremium: false },
    { title: "記事2", excerpt: "二番目の記事", author: "佐藤", isPremium: true },
    { title: "記事3", excerpt: "三番目の記事", author: "鈴木", isPremium: false }
  ]
}
```

結果:
```html
<template data-gen-scope="" data-gen-repeat="articles" data-gen-repeat-name="article">
  <div class="article-card">
    <h3 data-gen-text="article.title">タイトル</h3>
    <p data-gen-text="article.excerpt">要約</p>
    <small data-gen-text="article.author">著者</small>
    <span data-gen-if="article.isPremium">🌟 プレミアム</span>
  </div>
</template>
<div data-gen-cloned="" class="article-card">
    <h3>記事1</h3>
    <p>最初の記事です</p>
    <small>田中</small>

  </div>
<div data-gen-cloned="" class="article-card">
    <h3>記事2</h3>
    <p>二番目の記事</p>
    <small>佐藤</small>
    <span>🌟 プレミアム</span>
  </div>
<div data-gen-cloned="" class="article-card">
    <h3>記事3</h3>
    <p>三番目の記事</p>
    <small>鈴木</small>

  </div>
```

**重要**: 
- `data-gen-repeat`は`<template>`タグに設定します
- `data-gen-repeat-name`を使用することで、繰り返しの各要素に `article` という変数名でアクセスできます
- `rootParserType: 'childElement'`を使用した場合、HTML要素のみが出力されます
- `data-gen-text`で置き換えられた要素内では、`data-gen-cloned`属性は付与されません

**ネストした繰り返し**:
```html
<template data-gen-scope="" data-gen-repeat="categories" data-gen-repeat-name="category">
  <div>
    <h2 data-gen-text="category.name">カテゴリ名</h2>
    <template data-gen-scope="" data-gen-repeat="category.posts" data-gen-repeat-name="post">
      <article>
        <h3 data-gen-text="post.title">記事タイトル</h3>
      </article>
    </template>
  </div>
</template>
```

**注意事項**:
- **`data-gen-repeat`と`data-gen-repeat-name`は`<template>`タグ専用**です（他のタグには設定できません）
- **`data-gen-repeat-name`は必須**です（省略すると処理がスキップされ、警告が出ます）
- `data-gen-repeat-name`で指定した変数名でアクセス可能
- 配列が空の場合、要素は生成されない（警告なし）
- 対象が配列でない（未定義・`null` 等）場合は、要素を生成せず警告を出して処理を続ける（例外にしたい場合は `strictRepeat: true`）
- 任意項目の配列（値が無いことがある）は、繰り返す `<template>` 自身に `data-gen-if` を付けると警告なしでスキップできる（`<template data-gen-scope="" data-gen-if="tags" data-gen-repeat="tags" data-gen-repeat-name="tag">`）
- ネストする場合は内側にも`<template data-gen-scope="">`が必要

### 共通ソースの取り込み（data-gen-include）

**用途**: 外部のHTMLコンテンツを動的に読み込んでテンプレートに挿入

```html
<template data-gen-scope="" data-gen-include="header"></template>
<template data-gen-scope="" data-gen-include="footer"></template>
```

#### includeIo関数の定義

`includeIo`は**単一の関数**として定義し、キーに応じて適切なコンテンツを返します：

```javascript
const includeIo = async (key, baseData) => {
  switch (key) {
    case 'header':
      // ファイルやAPIから動的に取得
      const response = await fetch('/api/header');
      return await response.text();
      
    case 'footer':
      // ファイルシステムから読み込み
      return await fs.readFile('./templates/footer.html', 'utf-8');
      
    case 'navigation':
      // baseDataを使用した動的生成
      return `<nav><a href="/">${baseData.siteName}</a></nav>`;
      
    default:
      throw new Error(`Unknown key: ${key}`);
  }
};

const result = await process({
  html: '<template data-gen-scope="" data-gen-include="header"></template>',
  data: { siteName: "My Site" },
  includeIo
});
```

#### baseDataの活用

`includeIo`関数の第2引数として、現在のテンプレートデータ（`baseData`）が渡されます：

```javascript
const includeIo = async (key, baseData) => {
  if (key === 'userProfile') {
    // baseDataを使用してユーザー固有のコンテンツを生成
    return `
      <div class="profile">
        <h3>Hello, ${baseData.user.name}!</h3>
        <p>Role: ${baseData.user.role}</p>
      </div>
    `;
  }
  // 他のキーの処理...
};
```

#### includeコンテンツ内でのディレクティブ使用

`includeIo`が返すHTMLの中にgentlディレクティブ（`data-gen-text`、`data-gen-html`、`data-gen-scope`など）を含めることができます。includeされたコンテンツは再帰的に処理されます：

```javascript
const includeIo = async (key, baseData) => {
  if (key === 'userProfile') {
    // gentlディレクティブを含むHTMLを返す
    return `
      <div class="profile">
        <h3 data-gen-text="user.name">名前</h3>
        <p data-gen-text="user.role">役割</p>
      </div>
    `;
  }
};

const result = await process({
  html: '<template data-gen-scope="" data-gen-include="userProfile"></template>',
  data: { user: { name: "田中太郎", role: "管理者" } },
  includeIo
});
// → <div class="profile"><h3>田中太郎</h3><p>管理者</p></div>
```

ネストした`data-gen-scope`や`data-gen-repeat`も使用できます：

```javascript
const includeIo = async (key, baseData) => {
  if (key === 'itemList') {
    return `
      <div>
        <h2 data-gen-text="title">タイトル</h2>
        <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item">
          <span data-gen-text="item.name">名前</span>
        </template>
      </div>
    `;
  }
};
```

#### data-gen-repeatとの連携

`data-gen-include`は`data-gen-repeat`内でも使用でき、各繰り返し要素のデータが`baseData`として渡されます：

```html
<template data-gen-scope="" data-gen-repeat="articles" data-gen-repeat-name="article">
  <div class="article">
    <h2 data-gen-text="article.title">タイトル</h2>
    <!-- article のデータが baseData として includeIo に渡される -->
    <template data-gen-scope="" data-gen-include="articleFooter"></template>
  </div>
</template>
```

#### エラーハンドリング

- **`includeIo`関数が未定義**: エラーログを出力し、該当要素はスキップされます
- **指定されたキーが存在しない**: `includeIo`関数内でエラーを投げることで適切にハンドリング
- **読み込みエラー**: 例外が発生した場合、ログに記録されテンプレートのみ残ります

```javascript
const includeIo = async (key, baseData) => {
  try {
    // ファイル読み込みやAPI取得処理
    return await loadTemplate(key);
  } catch (error) {
    console.error(`Failed to load template: ${key}`, error);
    throw error; // エラーを再投げしてGentlにハンドリングを委ねる
  }
};
```

### data-gen-json（JSON生成）

**用途**: データをJSON文字列として出力（デバッグや確認用途）

```html
<template data-gen-scope="">
  <pre data-gen-json="userSettings">設定データ</pre>
  <script data-gen-json="config" type="application/json">/* 設定 */</script>
</template>
```

データ:
```javascript
{
  userSettings: { theme: "dark", language: "ja", notifications: true },
  config: { apiUrl: "https://api.example.com", timeout: 5000 }
}
```

結果:
```html
<template data-gen-scope=""><!-- 元のテンプレート --></template>
<pre data-gen-cloned="">{"theme":"dark","language":"ja","notifications":true}</pre>
<script data-gen-cloned="" type="application/json">{"apiUrl":"https://api.example.com","timeout":5000}</script>
```

### data-gen-attrs（動的属性）

**用途**: 要素の属性を動的に設定

```html
<template data-gen-scope="">
  <img data-gen-attrs="src:image.url,alt:image.alt,class:image.cssClass" src="default.jpg" alt="デフォルト画像">
  <a data-gen-attrs="href:link.url,target:link.target" href="#" data-gen-text="link.text">リンク</a>
</template>
```

データ:
```javascript
{
  image: { 
    url: "photo.jpg", 
    alt: "美しい風景写真", 
    cssClass: "responsive-image" 
  },
  link: { 
    url: "https://example.com", 
    target: "_blank", 
    text: "外部サイトを開く" 
  }
}
```

結果:
```html
<template data-gen-scope=""><!-- 元のテンプレート --></template>
<img data-gen-cloned="" src="photo.jpg" alt="美しい風景写真" class="responsive-image">
<a data-gen-cloned="" href="https://example.com" target="_blank">外部サイトを開く</a>
```

**書式**: `属性名:データパス,属性名:データパス,...`
- 複数の属性をカンマで区切って指定
- データが`undefined`または`null`の場合、その属性は削除される

### data-gen-comment（コメント）

**用途**: 生成時に要素を完全に削除（コメントアウト）

```html
<template data-gen-scope="">
  <div data-gen-text="title">タイトル</div>
  <div data-gen-comment="">この要素は生成時に削除される</div>
  <p data-gen-text="content">コンテンツ</p>
</template>
```

結果:
```html
<template data-gen-scope="">
  <div data-gen-text="title">タイトル</div>
  <div data-gen-comment="">この要素は生成時に削除される</div>
  <p data-gen-text="content">コンテンツ</p>
</template>
<div data-gen-cloned="">実際のタイトル</div>
<!-- data-gen-comment の要素は生成されない -->
<p data-gen-cloned="">実際のコンテンツ</p>
```

**用途例**:
- 開発時のメモやプレースホルダー
- 条件に関係なく常に非表示にしたい要素

**注意**: `data-gen-comment`が設定された要素は、生成されたHTMLには含まれませんが、テンプレート内には残ります。

### data-gen-insert-before（挿入位置制御）

**用途**: 生成された要素をテンプレートの前に挿入

```html
<!-- デフォルト（テンプレートの後に挿入） -->
<template data-gen-scope="">
  <div data-gen-text="message">メッセージ</div>
</template>

<!-- テンプレートの前に挿入 -->
<template data-gen-scope="" data-gen-insert-before="">
  <div data-gen-text="message">メッセージ</div>
</template>
```

**デフォルトの挿入順序**:
```html
<!-- 生成前 -->
<template data-gen-scope="">
  <div data-gen-text="message">メッセージ</div>
</template>

<!-- 生成後（デフォルト） -->
<template data-gen-scope="">
  <div data-gen-text="message">メッセージ</div>
</template>
<div data-gen-cloned="">実際のメッセージ</div>
```

**data-gen-insert-before 使用時**:
```html
<!-- 生成後 -->
<div data-gen-cloned="">実際のメッセージ</div>
<template data-gen-scope="" data-gen-insert-before="">
  <div data-gen-text="message">メッセージ</div>
</template>
```

## 本番出力でテンプレートの中身を空にする（emptyTemplateContent）

Gentl は `<template>` を出力に残します（再描画できるようにするため）。ただし、LINE などのクローラー／リンクプレビューは `<template>` の中身も通常の要素として読むことがあり、テンプレート内のプレースホルダ（ダミーの `<title>`・`og:*`・見出し・本文など）を本物より先に拾ってしまうことがあります。

オプション `emptyTemplateContent: true` を指定すると、描画がすべて終わったあとで、出力に残るテンプレートの**中身だけ**を空にします。

```javascript
const result = await process(
  { html, data },
  { domEnvironment: JSDOM, emptyTemplateContent: true }
);
```

```html
<!-- 生成前 -->
<ul>
  <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item">
    <li data-gen-text="item">x</li>
  </template>
</ul>

<!-- 生成後（emptyTemplateContent: true） -->
<ul>
  <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item"></template>
  <li data-gen-cloned="">a</li>
  <li data-gen-cloned="">b</li>
</ul>
```

- **タグと属性は残します**（`data-gen-*` も、`id`・`class` などもそのまま）。`:nth-of-type` / `:last-of-type` など、並び順に依存する CSS の結果が変わらないようにするためです。
- **対象は `data-gen-scope` を持つ `<template>` だけ**です（Gentl が処理対象として扱うのと同じ条件）。`data-gen-scope` の無い `<template>` は、サイト側の JavaScript が実行時に使うものかもしれないので触りません（生成結果の中に含まれるものも同様）。
- 条件（`data-gen-if`）が偽で描画されなかったもの、繰り返しが 0 件だったもの、`data-gen-include` のマーカー（元から空）、`data-gen-comment` のテンプレートなど、出力に残る `data-gen-scope` 付きのテンプレートはすべて空になります。
- 入れ子の `<template>` は外側の中身の一部なので、外側を空にすれば一緒に消えます（入れ子の描画結果は残ります）。
- `scope` を指定して処理した場合も、**スコープに関係なく**すべての `data-gen-scope` 付きテンプレートを空にします。スコープごとに何回かに分けて処理する場合は、最後の 1 回にだけ指定してください。
- 既定値は `false`（従来どおり中身を残す。出力は変わりません）。

> ⚠️ **本番の最終出力専用です。** 中身を空にした HTML は、もう一度 `process` にかけても（再 bake しても）元のテンプレートが無いので描画できません。前回の生成結果（`data-gen-cloned`）が取り除かれるだけで、何も生成されなくなります。テンプレートの元 HTML は別に保管し、そこから毎回生成してください。また、ブラウザ側で Gentl を動かして再描画するページ（プレビュー等）には使わないでください。

## 実行例

### 🏗️ 基本的なテンプレート生成

```javascript
import { process } from '@c-time/gentl';

const html = `
<template data-gen-scope="">
  <div data-gen-text="title">Default Title</div>
  <ul>
    <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item">
      <li data-gen-text="item">Default Item</li>
    </template>
  </ul>
</template>
`;

const data = {
  title: 'Welcome to Gentl',
  items: ['Item 1', 'Item 2', 'Item 3']
};

// ブラウザ環境
const result = process({ html, data });
console.log(result.html);
```

### 🎯 出力結果

```html
<template data-gen-scope="">
  <div data-gen-text="title">Default Title</div>
  <ul>
    <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item">
      <li data-gen-text="item">Default Item</li>
    </template>
  </ul>
</template>
<div data-gen-cloned="">Welcome to Gentl</div>
<ul data-gen-cloned="">
    <li>Item 1</li><li>Item 2</li><li>Item 3</li>
  </ul>
```

### 🎯 スコープフィルタリングの実行例

```javascript
import { process } from '@c-time/gentl';
import { JSDOM } from 'jsdom';

const html = `
<template data-gen-scope="header main">
  <h1 data-gen-text="title">タイトル</h1>
</template>

<template data-gen-scope="sidebar">
  <aside data-gen-text="sidebarContent">サイドバー</aside>
</template>

<template data-gen-scope="footer">
  <footer data-gen-text="footerText">フッター</footer>
</template>
`;

const data = {
  title: 'メインタイトル',
  sidebarContent: 'サイドバー情報',
  footerText: '© 2024 サイト名'
};

// メインコンテンツのみ処理（headerスコープを含むテンプレートのみ）
const mainOnly = await process({
  html,
  data,
  scope: 'main'  // "header main"スコープが処理される
}, { domEnvironment: JSDOM });

// 全体処理
const fullPage = await process({
  html,
  data
  // scopeなし = 全テンプレート処理
}, { domEnvironment: JSDOM });
```

### 💡 重要なポイント

- 📦 **テンプレート保持**: 元の`<template>`タグは常に保持されます（`emptyTemplateContent: true` のときは、タグと属性だけを残して中身を空にします）
- 🏷️ **識別属性**: 生成されたコンテンツには`data-gen-cloned`属性が付きます
- 🔧 **再利用可能**: 同じテンプレートで異なるデータを何度でも生成可能（`emptyTemplateContent: true` で出力したものは除く）
- 🎯 **スコープ制御**: `scope`パラメータで処理範囲を精密制御可能

## ライセンス

ISC