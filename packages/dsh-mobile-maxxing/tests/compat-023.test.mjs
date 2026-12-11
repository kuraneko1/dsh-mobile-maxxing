import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { apply as applyHost } from "../index.js";
import { checkConnectionAuth } from "../lib/auth.js";

function runPluginWithConnection(connection, { origin = "http://127.0.0.1:3080" } = {}) {
	const routes = new Map();
	const services = {
		webServer: {
			register(route) {
				routes.set(route.path, route);
				return () => routes.delete(route.path);
			},
			tapIndex() {
				return () => {};
			},
			getOrigin: () => origin,
		},
		connection,
		profileContext: { name: "compat-test" },
		sessions: { get: () => undefined },
		agents: { get: () => undefined },
	};
	const createScope = () => ({
		...services,
		get: (name) => services[name],
		on: () => () => {},
		effect(fn) {
			const dispose = fn();
			return typeof dispose === "function" ? dispose : () => {};
		},
	});
	const ctx = {
		...createScope(),
		inject(_deps, fn) {
			return fn(createScope());
		},
	};
	applyHost(ctx, {});
	return routes;
}

async function invoke(route, { method = "GET", url = route.path, headers = {}, peer = undefined } = {}) {
	const req = Readable.from([]);
	req.method = method;
	req.url = url;
	req.headers = headers;
	let status = 0;
	let body = "";
	await route.handler(req, {
		writeHead(code) {
			status = code;
		},
		end(chunk) {
			if (typeof chunk === "string") body += chunk;
			else if (Buffer.isBuffer(chunk)) body += chunk.toString("utf8");
		},
	}, peer);
	return { status, body };
}

test("checkConnectionAuth supports 0.2.2 requestRejection, 0.2.3+ peer, and 0.2.3+ admit()", () => {
	assert.equal(checkConnectionAuth({ requestRejection: () => 401 }, {}), 401);
	assert.equal(checkConnectionAuth({ requestRejection: () => undefined }, {}), undefined);
	assert.equal(checkConnectionAuth({ requestRejection: () => 401, admit: () => ({ rejection: 403 }) }, {}, { principal: { kind: "owner" } }), undefined);
	assert.equal(checkConnectionAuth({ admit: () => ({ rejection: 403 }) }, {}, null), 403);
	assert.equal(checkConnectionAuth({ admit: () => ({ rejection: undefined }) }, {}), 401);
	assert.equal(checkConnectionAuth({ admit: () => ({ peer: undefined }) }, {}), 401);
	assert.equal(checkConnectionAuth({ admit: () => ({ rejection: 403 }) }, {}, { principal: { kind: "owner" } }), undefined);
	assert.equal(checkConnectionAuth({ admit: () => ({ rejection: 403 }) }, {}), 403);
	assert.equal(checkConnectionAuth({ admit: () => ({ peer: {} }) }, {}), undefined);
	assert.equal(checkConnectionAuth(undefined, {}), 503);
});

test("0.2.3+ routes declare anonymous auth for PWA assets and required auth for APIs", async () => {
	const home = mkdtempSync(join(tmpdir(), "rdsh-compat023-"));
	const prevHome = process.env.DSH_HOME;
	process.env.DSH_HOME = home;
	try {
		const routes = runPluginWithConnection({
			admit(req) {
				if (req.headers.authorization === "Bearer ok") return { peer: { principal: { kind: "owner" } } };
				return { rejection: 401 };
			},
		});

		for (const publicPath of [
			"/dsh-mobile-maxxing.webmanifest",
			"/sw.js",
			"/pwa/icon-192.png",
			"/pwa/icon-512.png",
		]) {
			assert.equal(routes.get(publicPath)?.auth, "anonymous", `${publicPath} must be anonymous for 0.2.3+`);
			const res = await invoke(routes.get(publicPath));
			assert.equal(res.status, 200, `${publicPath} should serve anonymously`);
		}

		for (const protectedPath of [
			"/dsh-mobile-maxxing/plugin-version",
			"/dsh-mobile-maxxing/update-plugins",
			"/api/rdsh-mobile-ux/live-speed",
			"/api/rdsh-mobile-ux/download",
			"/api/dsh-mobile-maxxing/push/vapid",
			"/api/dsh-mobile-maxxing/push/config",
			"/api/dsh-mobile-maxxing/push/subscribe",
			"/api/dsh-mobile-maxxing/push/unsubscribe",
			"/api/dsh-mobile-maxxing/push/ack",
			"/api/dsh-mobile-maxxing/push/mobile-send",
			"/api/dsh-mobile-maxxing/push/preview",
			"/api/dsh-mobile-maxxing/push/summary-model",
			"/api/dsh-mobile-maxxing/push/test",
		]) {
			assert.equal(routes.get(protectedPath)?.auth, "required", `${protectedPath} must require auth`);
		}

		const denied = await invoke(routes.get("/dsh-mobile-maxxing/plugin-version"), {
			url: "/dsh-mobile-maxxing/plugin-version?local=1",
		});
		assert.equal(denied.status, 401);

		const admittedViaPeer = await invoke(routes.get("/dsh-mobile-maxxing/plugin-version"), {
			url: "/dsh-mobile-maxxing/plugin-version?local=1",
			peer: { principal: { kind: "owner" } },
		});
		assert.equal(admittedViaPeer.status, 200);
		assert.ok(JSON.parse(admittedViaPeer.body).current);

		const admittedViaAdmit = await invoke(routes.get("/api/dsh-mobile-maxxing/push/summary-model"), {
			headers: { authorization: "Bearer ok" },
		});
		assert.equal(admittedViaAdmit.status, 200);

		const liveSpeedDenied = await invoke(routes.get("/api/rdsh-mobile-ux/live-speed"));
		assert.equal(liveSpeedDenied.status, 401);

		const liveSpeedAllowed = await invoke(routes.get("/api/rdsh-mobile-ux/live-speed"), {
			peer: { principal: { kind: "owner" } },
		});
		assert.equal(liveSpeedAllowed.status, 200);

		const downloadDenied = await invoke(routes.get("/api/rdsh-mobile-ux/download"));
		assert.equal(downloadDenied.status, 401);

		const downloadAllowed = await invoke(routes.get("/api/rdsh-mobile-ux/download"), {
			peer: { principal: { kind: "owner" } },
		});
		assert.equal(downloadAllowed.status, 404);

		const updateDenied = await invoke(routes.get("/dsh-mobile-maxxing/update-plugins"));
		assert.equal(updateDenied.status, 401);

		const updateAllowedGet = await invoke(routes.get("/dsh-mobile-maxxing/update-plugins"), {
			peer: { principal: { kind: "owner" } },
		});
		assert.equal(updateAllowedGet.status, 405);

		const subscribeDenied = await invoke(routes.get("/api/dsh-mobile-maxxing/push/subscribe"));
		assert.equal(subscribeDenied.status, 401);

		const summaryPostDenied = await invoke(routes.get("/api/dsh-mobile-maxxing/push/summary-model"), {
			method: "POST",
		});
		assert.equal(summaryPostDenied.status, 401);

		const summaryPostAllowed = await invoke(routes.get("/api/dsh-mobile-maxxing/push/summary-model"), {
			method: "POST",
			headers: { authorization: "Bearer ok" },
		});
		assert.equal(summaryPostAllowed.status, 400);
	} finally {
		if (prevHome === undefined) delete process.env.DSH_HOME;
		else process.env.DSH_HOME = prevHome;
		rmSync(home, { recursive: true, force: true });
	}
});
