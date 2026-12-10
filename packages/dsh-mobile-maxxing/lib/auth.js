/**
 * Check request authorization across DSH host generations:
 * - DSH 0.2.1 / 0.2.2 exposes `connection.requestRejection(req)`
 * - DSH 0.2.3+ enforces `WebServer` route `auth` before invoking
 *   `handler(req, res, peer)` and exposes `connection.admit(request)` for
 *   direct handler calls.
 *
 * @param {object|undefined} connection
 * @param {object} req
 * @param {object|undefined} [peer]
 * @returns {number|undefined} HTTP error status (401/403/503), or undefined when admitted.
 */
export function checkConnectionAuth(connection, req, peer) {
	if (typeof connection?.requestRejection === "function") {
		return connection.requestRejection(req);
	}
	if (peer !== undefined) return undefined;
	if (typeof connection?.admit === "function") {
		const admission = connection.admit({
			headers: req?.headers ?? {},
			method: req?.method,
			url: req?.url,
		});
		if (admission && typeof admission === "object") {
			if ("rejection" in admission) return admission.rejection;
			if ("peer" in admission) return undefined;
		}
		return 401;
	}
	return 503;
}
