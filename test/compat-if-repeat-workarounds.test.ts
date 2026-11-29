import { test } from 'node:test';
import { type GentlJOptions, process } from "../src/index.ts";
import formatHtml from "./formatHtml.ts";
import { createTestOptions, TestLogger } from './test-helper.ts';

// 1.3.4 までの挙動（空配列が真・repeat 失敗で例外）を前提に書かれた既存テンプレートの
// 回避の書き方が、修正後も同じ出力・警告なしになることを確認する（既存サイトを壊さない）。
// 期待値は 1.3.4 の出力と一致することを確認済み。

const options: Partial<GentlJOptions> = createTestOptions({
  rootParserType: "childElement",
});

const run = async (html: string, data: object) => {
  const logger = new TestLogger();
  const result = await process({ html, data }, { ...options, logger: logger.log });
  return { html: result.html, logs: logger.logs };
};

// 外側の <template> で値の有無、内側の要素で件数を判定する書き方
const OUTER_TEMPLATE_INNER_LENGTH = `<template data-gen-scope="" data-gen-if="relatedItems">
  <section class="related" data-gen-if="relatedItems.length">
    <h2>関連記事</h2>
    <ul>
      <template data-gen-scope="" data-gen-repeat="relatedItems" data-gen-repeat-name="item">
        <li data-gen-text="item.title">関連記事タイトル</li>
      </template>
    </ul>
  </section>
</template>`;

for (const [label, data] of [
  ["未定義", {}],
  ["null", { relatedItems: null }],
  ["空配列", { relatedItems: [] }],
] as const) {
  test(`互換: 外側 template の if＋内側の length（${label}）は何も出さず警告もない`, async ({ assert }) => {
    const r = await run(OUTER_TEMPLATE_INNER_LENGTH, data);
    assert.equal(r.html, OUTER_TEMPLATE_INNER_LENGTH);
    assert.equal(r.logs.length, 0, JSON.stringify(r.logs));
  });
}

test("互換: 外側 template の if＋内側の length（2 件）は見出しごと描画", async ({ assert }) => {
  const r = await run(OUTER_TEMPLATE_INNER_LENGTH, { relatedItems: [{ title: "A" }, { title: "B" }] });
  assert.equal(
    await formatHtml(r.html),
    await formatHtml(`${OUTER_TEMPLATE_INNER_LENGTH}
<section data-gen-cloned="" class="related">
  <h2>関連記事</h2>
  <ul>
    <li>A</li>
    <li>B</li>
  </ul>
</section>`)
  );
  assert.equal(r.logs.length, 0);
});

// repeat する <template> 自身に data-gen-if を付ける書き方
const IF_ON_REPEAT_TEMPLATE = `<ul>
  <template data-gen-scope="" data-gen-if="tags" data-gen-repeat="tags" data-gen-repeat-name="tag">
    <li data-gen-text="tag.name">タグ</li>
  </template>
</ul>`;

for (const [label, data] of [
  ["未定義", {}],
  ["null", { tags: null }],
  ["空配列", { tags: [] }],
] as const) {
  test(`互換: repeat する template 自身の if（${label}）は何も出さず警告もない`, async ({ assert }) => {
    const r = await run(IF_ON_REPEAT_TEMPLATE, data);
    assert.equal(r.html, IF_ON_REPEAT_TEMPLATE);
    assert.equal(r.logs.length, 0, JSON.stringify(r.logs));
  });
}

test("互換: repeat する template 自身の if（2 件）は従来どおり描画", async ({ assert }) => {
  const r = await run(IF_ON_REPEAT_TEMPLATE, { tags: [{ name: "x" }, { name: "y" }] });
  assert.equal(
    await formatHtml(r.html),
    await formatHtml(`<ul>
  <template data-gen-scope="" data-gen-if="tags" data-gen-repeat="tags" data-gen-repeat-name="tag">
    <li data-gen-text="tag.name">タグ</li>
  </template>
  <li data-gen-cloned="">x</li>
  <li data-gen-cloned="">y</li>
</ul>`)
  );
  assert.equal(r.logs.length, 0);
});

// 必ず配列になるデータ向けの 1 段の書き方
const TEMPLATE_LENGTH = `<template data-gen-scope="" data-gen-if="relatedItems.length">
  <section><h2>関連記事</h2><ul>
    <template data-gen-scope="" data-gen-repeat="relatedItems" data-gen-repeat-name="item"><li data-gen-text="item.title">t</li></template>
  </ul></section>
</template>`;

test("互換: template の if に items.length（空配列）は何も出さない", async ({ assert }) => {
  const r = await run(TEMPLATE_LENGTH, { relatedItems: [] });
  assert.equal(r.html, TEMPLATE_LENGTH);
  assert.equal(r.logs.length, 0);
});

test("互換: template の if に items.length（2 件）は描画", async ({ assert }) => {
  const r = await run(TEMPLATE_LENGTH, { relatedItems: [{ title: "A" }, { title: "B" }] });
  assert.equal(
    await formatHtml(r.html),
    await formatHtml(`${TEMPLATE_LENGTH}
<section data-gen-cloned=""><h2>関連記事</h2><ul>
  <li>A</li>
  <li>B</li>
</ul></section>`)
  );
  assert.equal(r.logs.length, 0);
});
