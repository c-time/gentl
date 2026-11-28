import { test } from 'node:test';
import { type GentlJOptions, process } from "../src/index.ts";
import { createTestOptions, TestLogger } from './test-helper.ts';

// データパスの途中が null のときも、undefined と同じく「警告して undefined」として扱い、
// TypeError でページ全体を失敗させない。

const options: Partial<GentlJOptions> = createTestOptions({
  rootParserType: "childElement",
});

test("pickData: 途中が null の data-gen-text は空文字＋警告", async ({ assert }) => {
  const logger = new TestLogger();
  const result = await process(
    {
      html: `<template data-gen-scope=""><p data-gen-text="user.name">tpl</p><h1 data-gen-text="title">t</h1></template>`,
      data: { user: null, title: "TITLE" },
    },
    { ...options, logger: logger.log }
  );
  assert.ok(result.html.includes(`<p data-gen-cloned=""></p>`), result.html);
  assert.ok(result.html.includes("TITLE"), result.html);

  const warns = logger.getLogsByLevel("warn");
  assert.equal(warns.length, 1, JSON.stringify(logger.logs));
  assert.equal(warns[0].message, "Data reference error");
  assert.equal(warns[0].context?.formula, "user.name");
  assert.match(warns[0].context?.error?.message ?? "", /user is null/);
});

test("pickData: 深い途中が null でも同様（a.b.c.d）", async ({ assert }) => {
  const logger = new TestLogger();
  const result = await process(
    {
      html: `<template data-gen-scope=""><p data-gen-text="a.b.c.d">tpl</p></template>`,
      data: { a: { b: null } },
    },
    { ...options, logger: logger.log }
  );
  assert.ok(result.html.includes(`<p data-gen-cloned=""></p>`), result.html);
  assert.equal(logger.getLogsByLevel("warn").length, 1);
});

test("pickData: items が null のとき data-gen-if=\"items.length\" は偽（例外にならない）", async ({ assert }) => {
  const logger = new TestLogger();
  const result = await process(
    {
      html: `<template data-gen-scope=""><p data-gen-if="items.length" data-gen-text="mark">tpl</p></template>` +
        `<template data-gen-scope="" data-gen-if="items.length"><p data-gen-text="mark2">tpl</p></template>`,
      data: { items: null, mark: "SHOWN", mark2: "SHOWN2" },
    },
    { ...options, logger: logger.log }
  );
  assert.ok(!result.html.includes("SHOWN"), result.html);
  assert.equal(logger.getLogsByLevel("warn").length, 2);
});

test("pickData: 途中が null の data-gen-attrs は属性を外す", async ({ assert }) => {
  const result = await process(
    {
      html: `<template data-gen-scope=""><a href="#" data-gen-attrs="href:link.url">x</a></template>`,
      data: { link: null },
    },
    { ...options, logger: () => {} }
  );
  assert.ok(result.html.includes(`<a data-gen-cloned="">x</a>`), result.html);
});

test("pickData: 末端の値が null の場合は従来どおり（警告なし・空文字）", async ({ assert }) => {
  const logger = new TestLogger();
  const result = await process(
    {
      html: `<template data-gen-scope=""><p data-gen-text="user.name">tpl</p></template>`,
      data: { user: { name: null } },
    },
    { ...options, logger: logger.log }
  );
  assert.ok(result.html.includes(`<p data-gen-cloned=""></p>`), result.html);
  assert.equal(logger.logs.length, 0);
});

test("pickData: 途中が null の repeat 対象は配列でない扱いでスキップ", async ({ assert }) => {
  const logger = new TestLogger();
  const result = await process(
    {
      html: `<template data-gen-scope="" data-gen-repeat="post.tags" data-gen-repeat-name="tag"><li data-gen-text="tag">x</li></template>`,
      data: { post: null },
    },
    { ...options, logger: logger.log }
  );
  assert.ok(!result.html.includes("<li data-gen-cloned"), result.html);
  const messages = logger.getLogsByLevel("warn").map((l) => l.message);
  assert.deepEqual(messages, ["Data reference error", 'Repeat skipped: "post.tags" is not array (undefined)']);
});
