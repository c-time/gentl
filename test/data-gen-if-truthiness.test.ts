import { test } from 'node:test';
import { type GentlJOptions, process } from "../src/index.ts";
import { createTestOptions } from './test-helper.ts';

// data-gen-if の真偽判定（README「真偽値判定」準拠）の検証。
// 生成物には data-gen-text で "RENDERED" を出し、テンプレート側（元の中身）には出ないようにして判定する。

const options: Partial<GentlJOptions> = createTestOptions({
  rootParserType: "childElement",
});

const MARK = "RENDERED";

const renderElementIf = async (value: unknown): Promise<string> => {
  const result = await process(
    {
      html: `<template data-gen-scope=""><p data-gen-if="v" data-gen-text="mark">tpl</p></template>`,
      data: { v: value, mark: MARK },
    },
    options
  );
  return result.html;
};

const renderTemplateIf = async (value: unknown): Promise<string> => {
  const result = await process(
    {
      html: `<template data-gen-scope="" data-gen-if="v"><p data-gen-text="mark">tpl</p></template>`,
      data: { v: value, mark: MARK },
    },
    options
  );
  return result.html;
};

const cases: Array<[string, unknown, boolean]> = [
  // README に明記された偽
  ["false", false, false],
  ["undefined", undefined, false],
  ["null", null, false],
  ["0", 0, false],
  ['""', "", false],
  ["[]", [], false],
  // README に明記された真（配列は length > 0）
  ["true", true, true],
  ["[1]", [1], true],
  ["[{}]", [{}], true],
  // README に明記の無いもの（現行の挙動＝JavaScript の真偽値を維持）
  ["{}", {}, true],
  ['"false"', "false", true],
  ['"0"', "0", true],
  ["1", 1, true],
];

for (const [label, value, expected] of cases) {
  test(`gen-if element: ${label} -> ${expected ? "描画する" : "描画しない"}`, async ({ assert }) => {
    const html = await renderElementIf(value);
    assert.equal(html.includes(MARK), expected, html);
  });

  test(`gen-if template: ${label} -> ${expected ? "描画する" : "描画しない"}`, async ({ assert }) => {
    const html = await renderTemplateIf(value);
    assert.equal(html.includes(MARK), expected, html);
  });
}

test("gen-if: 空配列は repeat 内の要素の if でも偽", async ({ assert }) => {
  const result = await process(
    {
      html: `<template data-gen-scope="" data-gen-repeat="rows" data-gen-repeat-name="row"><div><span data-gen-if="row.tags" data-gen-text="row.name">tpl</span></div></template>`,
      data: { rows: [{ name: "HAS", tags: ["a"] }, { name: "EMPTY", tags: [] }] },
    },
    options
  );
  assert.ok(result.html.includes("HAS"), result.html);
  assert.ok(!result.html.includes("EMPTY"), result.html);
});

test("gen-if: 空配列は include で取り込んだ要素の if でも偽", async ({ assert }) => {
  const includeIo = async () =>
    `<p data-gen-if="empty" data-gen-text="a">x</p><p data-gen-if="filled" data-gen-text="b">y</p>`;
  const result = await process(
    {
      html: `<template data-gen-scope="" data-gen-include="part"></template>`,
      data: { empty: [], filled: [1], a: "EMPTY_SHOWN", b: "FILLED_SHOWN" },
      includeIo,
    },
    options
  );
  assert.ok(!result.html.includes("EMPTY_SHOWN"), result.html);
  assert.ok(result.html.includes("FILLED_SHOWN"), result.html);
});

test("gen-if: items.length による判定は従来どおり（0 は偽）", async ({ assert }) => {
  const empty = await process(
    {
      html: `<template data-gen-scope=""><p data-gen-if="items.length" data-gen-text="mark">tpl</p></template>`,
      data: { items: [], mark: MARK },
    },
    options
  );
  assert.ok(!empty.html.includes(MARK), empty.html);

  const filled = await process(
    {
      html: `<template data-gen-scope=""><p data-gen-if="items.length" data-gen-text="mark">tpl</p></template>`,
      data: { items: [1, 2], mark: MARK },
    },
    options
  );
  assert.ok(filled.html.includes(MARK), filled.html);
});
