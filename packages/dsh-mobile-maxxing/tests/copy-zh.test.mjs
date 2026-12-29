/**
 * Simplified Chinese copy pack. The dictionary is keyed by the authoritative
 * `en` table, so every rendered string has a translation and `copyFor("zh")`
 * never falls back to English in normal use.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { COPY, copyFor } from "../lib/copy.js";

const CLIENT = readFileSync(new URL("../client.js", import.meta.url), "utf8");

function functionBody(name) {
	const start = CLIENT.indexOf(`\n    function ${name}(`);
	assert.notEqual(start, -1, `${name} exists`);
	const end = CLIENT.indexOf("\n    }\n", start);
	assert.notEqual(end, -1, `${name} is terminated`);
	return CLIENT.slice(start, end);
}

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

test("selecting zh makes the plugin render Chinese through currentLang/t", () => {
	// Evaluate the real resolver and lookup with the unpacked copy table, the
	// same way the module does: a host zh-CN locale, the device picker, and
	// the System/browser language all have to resolve to the zh pack now.
	const sandbox = {
		COPY,
		document: { documentElement: { lang: "en" } },
		console,
	};
	sandbox.globalThis = sandbox;
	sandbox.__RDSH_PWA_LANG__ = "ja";
	vm.createContext(sandbox);
	const api = vm.runInContext(`
		let localDisplayLanguage = "";
		let localDisplaySystemLanguage = "";
		let localDisplayHostLanguage = "";
		${functionBody("knownLang")}\n    }
		${functionBody("currentLang")}\n    }
		${functionBody("t")}\n    }
		({
			known: (value) => knownLang(value),
			lang: () => currentLang(),
			t: (key) => t(key),
			setLocal(value) { localDisplayLanguage = value; },
			setSystem(value) { localDisplaySystemLanguage = value; },
			setHost(value) { localDisplayHostLanguage = value; },
		})
	`, sandbox);
	assert.equal(api.known("zh-CN"), "zh");
	assert.equal(api.lang(), "ja", "the host copy default still wins when no locale is set");
	// Device picker selection.
	api.setLocal("zh");
	assert.equal(api.lang(), "zh");
	assert.equal(api.t("tab.mobile"), "移动端");
	assert.equal(api.t("mux.settingsRow"), "设置");
	assert.equal(api.t("frame.menu"), "色框");
	assert.equal(api.t("notify.turn.detailCompleted"), "本轮已完成");
	// System follows the browser language; the Host locale follows DSH.
	api.setLocal("");
	api.setSystem("zh-CN");
	assert.equal(api.lang(), "zh");
	assert.equal(api.t("mobile.notifications"), "通知");
	api.setSystem("");
	api.setHost("zh-CN");
	assert.equal(api.lang(), "zh");
	assert.equal(api.t("notify.open"), "打开");
});
