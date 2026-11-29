import { test } from 'node:test';
import { type GentlJOptions, process } from "../src/index.ts";
import { createTestOptions, TestLogger } from './test-helper.ts';

// data-gen-repeat が描画できないとき（data-gen-repeat-name が無い／対象が配列でない）は
// 例外にせず、その repeat を 0 件として扱い警告する（README 準拠）。strictRepeat: true で従来どおり例外。

const options: Partial<GentlJOptions> = createTestOptions({
  rootParserType: "childElement",
});

const html = (attrs: string) =>
  `<template data-gen-scope=""><h1 data-gen-text="title">t</h1></template>` +
  `<template data-gen-scope="" ${attrs}><li data-gen-text="item">tpl</li></template>`;

const nonArrayCases: Array<[string, unknown]> = [
  ["undefined", undefined],
  ["null", null],
  ["文字列", "abc"],
  ["数値", 123],
  ["オブジェクト", { a: 1 }],
];

for (const [label, value] of nonArrayCases) {
  test(`repeat: 対象が配列でない（${label}）ときは描画せず、警告して処理を続ける`, async ({ assert }) => {
    const logger = new TestLogger();
    const data: Record<string, unknown> = { title: "TITLE" };
    if (value !== undefined) data.items = value;
    const result = await process(
      {
        html: html(`data-gen-repeat="items" data-gen-repeat-name="item"`),
        data,
      },
      { ...options, logger: logger.log }
    );

    // 他のテンプレートは描画される
    assert.ok(result.html.includes("TITLE"), result.html);
    // repeat は何も描画されない
    assert.ok(!result.html.includes("<li data-gen-cloned"), result.html);
    assert.ok(!result.html.includes("abc"), result.html);

    const warns = logger.getLogsByLevel("warn").filter((l) => l.message.startsWith("Repeat skipped"));
    assert.equal(warns.length, 1, JSON.stringify(logger.logs));
    assert.equal(warns[0].context?.attribute, "data-gen-repeat");
    assert.equal(warns[0].context?.formula, "items");
    assert.match(warns[0].message, /is not array/);
  });
}

test("repeat: data-gen-repeat-name が無いときは描画せず、警告して処理を続ける", async ({ assert }) => {
  const logger = new TestLogger();
  const result = await process(
    {
      html: html(`data-gen-repeat="items"`),
      data: { title: "TITLE", items: ["A1", "A2"] },
    },
    { ...options, logger: logger.log }
  );
  assert.ok(result.html.includes("TITLE"), result.html);
  assert.ok(!result.html.includes("A1"), result.html);

  const warns = logger.getLogsByLevel("warn");
  assert.equal(warns.length, 1, JSON.stringify(logger.logs));
  assert.match(warns[0].message, /^Repeat skipped: data-gen-repeat-name is missing/);
  assert.equal(warns[0].context?.formula, "items");
});

test("repeat: data-gen-repeat-name が空白のみでもスキップ＋警告", async ({ assert }) => {
  const logger = new TestLogger();
  const result = await process(
    {
      html: html(`data-gen-repeat="items" data-gen-repeat-name="  "`),
      data: { title: "TITLE", items: ["A1"] },
    },
    { ...options, logger: logger.log }
  );
  assert.ok(!result.html.includes("A1"), result.html);
  assert.equal(logger.getLogsByLevel("warn").length, 1);
});

test("repeat: logger が無いときは console.warn に出す", async ({ assert }) => {
  const originalWarn = console.warn;
  const calls: string[] = [];
  console.warn = (...args: unknown[]) => {
    calls.push(args.join(" "));
  };
  try {
    const result = await process(
      {
        html: html(`data-gen-repeat="items" data-gen-repeat-name="item"`),
        data: { title: "TITLE" },
      },
      options
    );
    assert.ok(result.html.includes("TITLE"));
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(calls.length, 1, calls.join("\n"));
  assert.match(calls[0], /\[Gentl\] Repeat skipped/);
});

test("repeat: 空配列は従来どおり 0 件で警告も出ない", async ({ assert }) => {
  const logger = new TestLogger();
  const result = await process(
    {
      html: html(`data-gen-repeat="items" data-gen-repeat-name="item"`),
      data: { title: "TITLE", items: [] },
    },
    { ...options, logger: logger.log }
  );
  assert.ok(result.html.includes("TITLE"));
  assert.equal(logger.logs.length, 0);
});

test("repeat: 入れ子の repeat が失敗しても外側の repeat の他の行は描画される", async ({ assert }) => {
  const logger = new TestLogger();
  const result = await process(
    {
      html: `<template data-gen-scope="" data-gen-repeat="posts" data-gen-repeat-name="post"><article><h2 data-gen-text="post.title">t</h2><ul><template data-gen-scope="" data-gen-repeat="post.tags" data-gen-repeat-name="tag"><li data-gen-text="tag">tag</li></template></ul></article></template>`,
      data: {
        posts: [
          { title: "P1", tags: ["T1", "T2"] },
          { title: "P2" }, // tags 未入力
          { title: "P3", tags: null },
        ],
      },
    },
    { ...options, logger: logger.log }
  );
  for (const s of ["P1", "P2", "P3", "T1", "T2"]) {
    assert.ok(result.html.includes(s), `${s} missing: ${result.html}`);
  }
  assert.equal(
    logger.getLogsByLevel("warn").filter((l) => l.message.startsWith("Repeat skipped")).length,
    2,
    JSON.stringify(logger.logs)
  );
});

test("repeat: 偽の要素の中にある入れ子 repeat は例外にならず、要素ごと消える", async ({ assert }) => {
  // 要素の data-gen-if は入れ子 <template> の展開より後に評価される（挙動は変えていない）。
  // 以前はここで入れ子 repeat が throw してページ全体が失敗していた。
  const logger = new TestLogger();
  const result = await process(
    {
      html: `<template data-gen-scope=""><h1 data-gen-text="title">t</h1><div class="tags" data-gen-if="tags"><template data-gen-scope="" data-gen-repeat="tags" data-gen-repeat-name="tag"><span data-gen-text="tag">x</span></template></div></template>`,
      data: { title: "TITLE" },
    },
    { ...options, logger: logger.log }
  );
  assert.ok(result.html.includes("TITLE"), result.html);
  assert.ok(!result.html.includes(`<div class="tags" data-gen-cloned`), result.html);
  assert.ok(!/<div[^>]*data-gen-cloned[^>]*class="tags"/.test(result.html), result.html);
  // 入れ子 repeat は先に評価されるため、要素が偽でも警告は 1 件出る
  assert.equal(logger.getLogsByLevel("warn").length, 1, JSON.stringify(logger.logs));
});

test("repeat: strictRepeat: true なら対象が配列でないとき従来どおり例外", async ({ assert }) => {
  await assert.rejects(
    () =>
      process(
        {
          html: html(`data-gen-repeat="items" data-gen-repeat-name="item"`),
          data: { title: "TITLE", items: null },
        },
        { ...options, strictRepeat: true }
      ),
    /"item" is not array at data-gen-repeat/
  );
});

test("repeat: strictRepeat: true なら data-gen-repeat-name が無いとき従来どおり例外", async ({ assert }) => {
  await assert.rejects(
    () =>
      process(
        {
          html: html(`data-gen-repeat="items"`),
          data: { title: "TITLE", items: ["A"] },
        },
        { ...options, strictRepeat: true }
      ),
    /data-gen-repeat depend data-gen-repeat-name/
  );
});
