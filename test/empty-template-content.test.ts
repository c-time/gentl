import { test } from "node:test";
import { JSDOM } from "jsdom";
import { type GentlJInput, type GentlJOptions, process } from "../src/index.ts";
import { HappyDOMEnvironment } from "./test-helper.ts";

// emptyTemplateContent（issue #9）: 全描画の完了後に gentl のテンプレート（template[data-gen-scope]）の
// 中身だけを空にする。タグと属性は残す。data-gen-scope の無い <template> には触らない。

const base: Partial<GentlJOptions> = {
  domEnvironment: JSDOM,
  rootParserType: "childElement",
};

const run = (input: GentlJInput, options?: Partial<GentlJOptions>) =>
  process(input, { ...base, ...options });

const runEmpty = (input: GentlJInput, options?: Partial<GentlJOptions>) =>
  run(input, { emptyTemplateContent: true, ...options });

// 既定（未指定）と false 明示は、従来と完全に同じ出力になる
test("emptyTemplateContent: 未指定・false では従来どおり template の中身を残す（出力は完全一致）", async ({ assert }) => {
  const inputs: GentlJInput[] = [
    {
      html: `<template data-gen-scope="">
  <div data-gen-text="name">Test</div>
</template>`,
      data: { name: "Name" },
    },
    {
      html: `<ul>
  <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item">
    <li data-gen-text="item">x</li>
  </template>
</ul>`,
      data: { items: ["a", "b"] },
    },
    {
      html: `<template data-gen-scope="">
  <div><template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item"><span data-gen-text="item">x</span></template></div>
</template>`,
      data: { items: ["a", "b"] },
    },
  ];
  for (const input of inputs) {
    const unset = await run(input);
    const off = await run(input, { emptyTemplateContent: false });
    assert.equal(off.html, unset.html);
    // 中身が残っていること（既定は無効）
    assert.match(unset.html, /<template data-gen-scope="[^"]*"[^>]*>\s*</);
    assert.doesNotMatch(unset.html, /<template data-gen-scope=""><\/template>/);
  }

  const unset = await run(inputs[0]);
  assert.equal(
    unset.html,
    `<template data-gen-scope="">
  <div data-gen-text="name">Test</div>
</template>
<div data-gen-cloned="">Name</div>`
  );
});

test("emptyTemplateContent: 単純な scope テンプレートの中身を空にし、描画結果は残す", async ({ assert }) => {
  const result = await runEmpty({
    html: `<template data-gen-scope="">
  <div data-gen-text="name">Test</div>
</template>`,
    data: { name: "Name" },
  });

  assert.equal(
    result.html,
    `<template data-gen-scope=""></template>
<div data-gen-cloned="">Name</div>`
  );
});

test("emptyTemplateContent: repeat の描画結果は全件残り、template は空になる", async ({ assert }) => {
  const result = await runEmpty({
    html: `<ul>
  <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item">
    <li data-gen-text="item">x</li>
  </template>
</ul>`,
    data: { items: ["a", "b"] },
  });

  assert.equal(
    result.html,
    `<ul>
  <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item"></template>
  <li data-gen-cloned="">a</li>
  <li data-gen-cloned="">b</li>
</ul>`
  );
});

test("emptyTemplateContent: repeat が 0 件・描画できない（配列でない）ときも template は空になる", async ({ assert }) => {
  const html = `<ul>
  <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item">
    <li data-gen-text="item">x</li>
  </template>
</ul>`;
  const expected = `<ul>
  <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item"></template>
</ul>`;

  assert.equal((await runEmpty({ html, data: { items: [] } })).html, expected);
  assert.equal(
    (await runEmpty({ html, data: {} }, { logger: () => {} })).html,
    expected
  );
});

test("emptyTemplateContent: data-gen-if が偽で描画されなかった template も空になる", async ({ assert }) => {
  const result = await runEmpty({
    html: `<template data-gen-scope="" data-gen-if="show">
  <p>placeholder</p>
</template>
<p>after</p>`,
    data: { show: false },
  });

  assert.equal(
    result.html,
    `<template data-gen-scope="" data-gen-if="show"></template>
<p>after</p>`
  );
});

test("emptyTemplateContent: 入れ子の template は外側と一緒に消え、入れ子の描画結果は残る", async ({ assert }) => {
  const result = await runEmpty({
    html: `<template data-gen-scope="">
  <div><template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item"><span data-gen-text="item">x</span></template></div>
</template>`,
    data: { items: ["a", "b"] },
  });

  assert.equal(
    result.html,
    `<template data-gen-scope=""></template>
<div data-gen-cloned="">
<span>a</span>
<span>b</span></div>`
  );
});

test("emptyTemplateContent: insert-before でも描画結果は template の前に残り、template は空になる", async ({ assert }) => {
  const result = await runEmpty({
    html: `<template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item" data-gen-insert-before="">
  <div data-gen-text="item.name">Test</div>
</template>`,
    data: { items: [{ name: "First" }, { name: "Second" }] },
  });

  assert.equal(
    result.html,
    `<div data-gen-cloned="">First</div>
<div data-gen-cloned="">Second</div>
<template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item" data-gen-insert-before=""></template>`
  );
});

test("emptyTemplateContent: template の属性（data-gen-* もそれ以外も）は順序・値ともそのまま残る", async ({ assert }) => {
  const openTag = `<template id="tpl" data-gen-scope="main article" class="a b" data-gen-if="show" data-gen-repeat="items" data-gen-repeat-name="item" data-foo="&quot;x&quot;">`;
  const result = await runEmpty({
    html: `${openTag}
  <p data-gen-text="item">x</p>
</template>`,
    data: { show: true, items: ["a"] },
  });

  assert.equal(
    result.html,
    `${openTag}</template>
<p data-gen-cloned="main article">a</p>`
  );
});

test("emptyTemplateContent: data-gen-scope の無い <template>（サイト側の JS 用）には触らない", async ({ assert }) => {
  const result = await runEmpty({
    html: `<template id="client-side"><li class="row">client</li></template>
<template data-gen-if="x"><p>not managed by gentl</p></template>
<template data-gen-scope="">
  <div>
    <h2 data-gen-text="title">dummy</h2>
    <template class="inner-client"><span>runtime</span></template>
  </div>
</template>`,
    data: { title: "Real", x: true },
  });

  assert.equal(
    result.html,
    `<template id="client-side"><li class="row">client</li></template>
<template data-gen-if="x"><p>not managed by gentl</p></template>
<template data-gen-scope=""></template>
<div data-gen-cloned="">
    <h2>Real</h2>
    <template class="inner-client"><span>runtime</span></template>
  </div>`
  );
});

test("emptyTemplateContent: data-gen-include のマーカー template（元から空）はそのまま", async ({ assert }) => {
  const result = await runEmpty({
    html: `<template data-gen-scope="" data-gen-include="header"></template>
<template data-gen-scope="" data-gen-include="footer">
</template>`,
    data: { siteName: "Site" },
    includeIo: async (key) =>
      key === "header"
        ? `<header data-gen-text="siteName">dummy</header>`
        : `<footer>foot</footer>`,
  });

  assert.equal(
    result.html,
    `<template data-gen-scope="" data-gen-include="header"></template>
<header data-gen-cloned="">Site</header>
<template data-gen-scope="" data-gen-include="footer"></template>
<footer data-gen-cloned="">foot</footer>`
  );
});

test("emptyTemplateContent: htmlDocument の head 内のプレースホルダ（title・og:*）も消える", async ({ assert }) => {
  const result = await process(
    {
      html: `<!DOCTYPE html><html><head><template data-gen-scope="" data-gen-insert-before=""><title data-gen-text="title">dummy</title><meta property="og:title" data-gen-attrs="content:title" content="dummy"></template></head><body></body></html>`,
      data: { title: "Real" },
    },
    { domEnvironment: JSDOM, emptyTemplateContent: true }
  );

  assert.doesNotMatch(result.html, /dummy/);
  assert.match(result.html, /<title data-gen-cloned="">Real<\/title>/);
  assert.match(result.html, /<meta property="og:title" content="Real" data-gen-cloned="">|<meta data-gen-cloned="" property="og:title" content="Real">/);
  assert.match(result.html, /<template data-gen-scope="" data-gen-insert-before=""><\/template><\/head>/);
});

test("emptyTemplateContent: scope 指定時もスコープに関係なく全ての gentl テンプレートを空にする", async ({ assert }) => {
  const result = await runEmpty({
    html: `<template data-gen-scope="header">
  <h1 data-gen-text="title">dummy</h1>
</template>
<template data-gen-scope="footer">
  <footer>dummy footer</footer>
</template>`,
    data: { title: "Real" },
    scope: "header",
  });

  assert.equal(
    result.html,
    `<template data-gen-scope="header"></template>
<h1 data-gen-cloned="header">Real</h1>
<template data-gen-scope="footer"></template>`
  );
});

test("emptyTemplateContent: happy-dom でも同じ出力", async ({ assert }) => {
  const input: GentlJInput = {
    html: `<ul>
  <template data-gen-scope="" data-gen-repeat="items" data-gen-repeat-name="item">
    <li data-gen-text="item">x</li>
  </template>
</ul>`,
    data: { items: ["a", "b"] },
  };
  const jsdom = await runEmpty(input);
  const happy = await runEmpty(input, { domEnvironment: HappyDOMEnvironment });
  assert.equal(happy.html, jsdom.html);
});

test("emptyTemplateContent: 空にした出力をもう一度処理しても template は同じ（空のまま）。ただし再 bake では描画結果が消える", async ({ assert }) => {
  const input: GentlJInput = {
    html: `<template data-gen-scope="" class="x">
  <div data-gen-text="name">Test</div>
</template>
<template id="client"><p>keep</p></template>`,
    data: { name: "Name" },
  };
  const first = await runEmpty(input);
  assert.equal(
    first.html,
    `<template data-gen-scope="" class="x"></template>
<div data-gen-cloned="">Name</div>
<template id="client"><p>keep</p></template>`
  );

  const second = await runEmpty({ ...input, html: first.html });
  const templates = (html: string) => html.match(/<template[^>]*>.*?<\/template>/gs);
  // 空にする処理自体は冪等（template タグ・属性・サイト側 template は変わらない）
  assert.deepEqual(templates(second.html), templates(first.html));
  // 中身が無いので再 bake では何も描画できない（本番の最終出力専用である理由）
  assert.doesNotMatch(second.html, /data-gen-cloned/);
});
