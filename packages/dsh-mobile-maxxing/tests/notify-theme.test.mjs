/**
 * The plugin's own in-app notification surfaces follow the DSH theme attribute
 * (`body[data-ds-dark-theme]`), not the OS media query. Only this package's
 * plain toast and its icon-tagged Toast banner are restyled; other shell
 * Toasts keep their stock dark surface.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const CLIENT = readFileSync(new URL("../client.js", import.meta.url), "utf8");
const TICK = String.fromCharCode(96);
function cssTemplate(name) {
	const match = CLIENT.match(new RegExp(`const ${name} = ${TICK}([\\s\\S]*?)${TICK};\\n`));
	assert.ok(match, `${name} exists`);
	return match[1];
}
const device = cssTemplate("CSS_DEVICE");
const phone = cssTemplate("CSS_PHONE");

test("the plugin toast paints light and dark from the DSH theme attribute", () => {
	assert.match(device, /\.rdsh-mux-toast \{[\s\S]*?background: #ffffff; color: #1f2328;[\s\S]*?border: \.5px solid rgba\(15,23,42,\.14\);[\s\S]*?box-shadow: 0 8px 24px rgba\(15,23,42,\.16\);/);
	assert.match(device, /body\[data-ds-dark-theme\] \.rdsh-mux-toast \{[\s\S]*?background: #25262a; color: #f2f4f7;/);
	assert.doesNotMatch(device, /prefers-color-scheme/, "notification surfaces follow DSH, not the OS");
	assert.doesNotMatch(phone, /prefers-color-scheme/, "notification surfaces follow DSH, not the OS");
});

test("only the icon-tagged in-app notice is restyled and its action is blue", () => {
	// The banner decorates an upstream hook, so it belongs to the mobile sheet.
	assert.doesNotMatch(device, /\[data-rdsh-notice-icon\]/, "the upstream hook stays out of the always-on sheet");
	const notice = /\[role="alert"\]:has\(\[data-rdsh-notice-icon\]\) \{([\s\S]*?)\}/.exec(phone);
	assert.ok(notice, "the icon-tagged notice rule exists");
	assert.match(notice[1], /background: #ffffff !important; color: #1f2328 !important;/);
	assert.match(notice[1], /border: \.5px solid rgba\(15,23,42,\.14\) !important;/);
	assert.match(phone, /\[role="alert"\]:has\(\[data-rdsh-notice-icon\]\) button \{ color: #2563eb !important; \}/);
	assert.match(phone, /body\[data-ds-dark-theme\] \[role="alert"\]:has\(\[data-rdsh-notice-icon\]\) \{[\s\S]*?background: #25262a !important; color: #f2f4f7 !important;/);
	assert.match(phone, /body\[data-ds-dark-theme\] \[role="alert"\]:has\(\[data-rdsh-notice-icon\]\) button \{ color: #6ea8ff !important; \}/);
	// The generic `.toast` class of the DSH primitive is not overridden.
	assert.doesNotMatch(phone, /(?<!:has\(\[data-rdsh-notice-icon\]\) )\.toast\s*\{/, "other Toasts remain stock");
});
