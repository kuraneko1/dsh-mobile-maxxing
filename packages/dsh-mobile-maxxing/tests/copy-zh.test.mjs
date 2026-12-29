/**
 * Simplified Chinese copy pack. The dictionary is keyed by the authoritative
 * `en` table, so every rendered string has a translation and `copyFor("zh")`
 * never falls back to English in normal use.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { COPY, copyFor } from "../lib/copy.js";

test("zh covers the complete en key set with non-empty strings", () => {
	assert.ok(COPY.zh, "the zh pack exists");
	const en = Object.keys(COPY.en);
	const zh = Object.keys(COPY.zh);
	assert.deepEqual(zh, en, "zh keys match en exactly");
	for (const lang of ["ja", "zh"]) {
		assert.deepEqual(Object.keys(COPY[lang]), en, `${lang} keys match en`);
	}
	for (const [key, value] of Object.entries(COPY.zh)) {
		assert.equal(typeof value, "string", `${key} is a string`);
		assert.notEqual(value.trim(), "", `${key} is not empty`);
	}
	assert.equal("mobile.pushDisabled" in COPY.zh, false, "local compatibility-only key is not part of upstream");
});

test("zh renders the mobile settings, colour frame and notification copy", () => {
	const zh = copyFor("zh");
	assert.equal(zh["tab.mobile"], "移动端");
	assert.equal(zh["mux.settingsRow"], "设置");
	assert.equal(zh["frame.menu"], "色框");
	assert.equal(zh["frame.color.blue"], "蓝色");
	assert.equal(zh["frame.clear"], "移除色框");
	assert.equal(zh["notify.turn.detailCompleted"], "本轮已完成");
	assert.equal(zh["notify.open"], "打开");
	assert.equal(zh["mobile.notifications"], "通知");
	assert.equal(zh["mux.summary.title"], "摘要模型");
	assert.equal(zh["mux.summary.missingModel"], "已保存（当前不可用）：{provider} / {model}");
});

test("copyFor falls back per missing key without dropping zh", () => {
	const partial = { en: { a: "A", b: "B" }, zh: { a: "甲" } };
	assert.deepEqual(copyFor("zh", partial), { a: "甲", b: "B" });
});
