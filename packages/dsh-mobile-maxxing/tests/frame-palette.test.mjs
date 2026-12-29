/**
 * The session colour-frame palette is anchored to the menu row that opened it.
 * The menu is destroyed when the row is chosen, so the row's rect has to be
 * snapshotted first; the popover then has to stay inside the visual viewport
 * and the measured safe-area insets, and flip above the row when the space
 * below is too small.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const CLIENT = readFileSync(new URL("../client.js", import.meta.url), "utf8");

function functionBody(name) {
	const start = CLIENT.indexOf(`\n    function ${name}(`);
	assert.notEqual(start, -1, `${name} exists`);
	const end = CLIENT.indexOf("\n    }\n", start);
	assert.notEqual(end, -1, `${name} is terminated`);
	return CLIENT.slice(start, end);
}

test("the menu row is measured before the menu is closed", () => {
	const body = functionBody("ColorFrameMenuItem");
	const closeAt = body.lastIndexOf("setMenuOpen(false)");
	const captureAt = body.indexOf("const anchorRect = frameAnchorRect(anchor)");
	assert.ok(captureAt > 0, "the row is snapshotted");
	assert.ok(closeAt > captureAt, "the snapshot happens before setMenuOpen(false)");
	assert.match(body.slice(0, closeAt), /document\.querySelectorAll\('\[role="menuitem"\], \[role="menu"\] button'\)/, "a missing event target falls back to the live menu row");
	assert.match(body.slice(0, closeAt), /t\("frame\.menu"\)/, "the fallback finds this package's own row label");
});

test("the palette stays inside the visual viewport and its safe insets", () => {
	const body = functionBody("showFramePalette");
	for (const needle of [
		"window.visualViewport",
		"viewport.offsetLeft",
		"viewport.offsetTop",
		"viewport.width",
		"viewport.height",
		'safeInset("left")',
		'safeInset("right")',
		'safeInset("top")',
		'safeInset("bottom")',
		"const below = anchorRect.bottom + 8;",
		"const above = anchorRect.top - 8 - height;",
		"if (below <= maxTop) top = clamp(below, minTop, maxTop);",
		"else if (above >= minTop) top = clamp(above, minTop, maxTop);",
	]) {
		assert.ok(body.includes(needle), `showFramePalette lost ${needle}`);
	}
	assert.ok(body.includes("frameAnchorRect(anchor)"), "a snapshot or element is accepted");
});

test("frameAnchorRect snapshots a DOM rect and copies a plain rect", () => {
	const body = `${functionBody("frameAnchorRect")}\n    }`;
	const context = { Element: class Element {}, Number };
	const anchorRect = vm.runInNewContext(`${body}\nframeAnchorRect`, context);
	const element = {
		getBoundingClientRect: () => ({ left: 10, top: 20, right: 40, bottom: 60, width: 30, height: 40 }),
	};
	assert.deepEqual({ ...anchorRect(element) }, { left: 10, top: 20, right: 40, bottom: 60, width: 30, height: 40 });
	assert.deepEqual({ ...anchorRect({ left: 1, top: 2, right: 11, bottom: 22, width: 10, height: 20 }) }, { left: 1, top: 2, right: 11, bottom: 22, width: 10, height: 20 });
	assert.equal(anchorRect(null), null);
	assert.equal(anchorRect({}), null);
	// The result is a copy: moving the live menu afterwards cannot move it.
	const source = { left: 1, top: 2, right: 3, bottom: 4, width: 2, height: 2 };
	const snapshot = anchorRect(source);
	source.left = 100;
	assert.equal(snapshot.left, 1);
});
