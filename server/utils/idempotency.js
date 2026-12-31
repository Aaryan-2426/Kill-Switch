const crypto = require("crypto");

/**
 * In-memory idempotency guard that prevents concurrent race conditions and
 * replays of the same transfer request (by explicit Idempotency-Key/requestId
 * or by short-window content fingerprint while in-flight).
 */
function createIdempotencyStore({
  completedTtlMs = 24 * 60 * 60 * 1000,
  fingerprintInFlightTtlMs = 60 * 1000,
} = {}) {
  const inFlight = new Map(); // key -> expiresAt
  const completed = new Map(); // key -> { status, result, expiresAt }

  function prune(now = Date.now()) {
    for (const [k, exp] of inFlight.entries()) {
      if (exp <= now) inFlight.delete(k);
    }
    for (const [k, entry] of completed.entries()) {
      if (entry.expiresAt <= now) completed.delete(k);
    }
  }

  function buildFingerprint({ caller, receiver, amountWei, purpose }) {
    const raw = `${(caller || "").toLowerCase()}|${receiver.toLowerCase()}|${amountWei.toString()}|${purpose}`;
    return `fp:${crypto.createHash("sha256").update(raw).digest("hex")}`;
  }

  function acquire({ requestId, fingerprint }) {
    const now = Date.now();
    prune(now);

    if (requestId) {
      if (inFlight.has(requestId)) {
        return { acquired: false, reason: "Transfer request is already in progress" };
      }
      if (completed.has(requestId)) {
        return {
          acquired: false,
          reason: "Duplicate transfer request (requestId already used)",
          previous: completed.get(requestId).result,
        };
      }
    }

    if (fingerprint && inFlight.has(fingerprint)) {
      return {
        acquired: false,
        reason: "Identical transfer request is already in progress",
      };
    }

    if (requestId) {
      inFlight.set(requestId, now + fingerprintInFlightTtlMs);
    }
    if (fingerprint) {
      inFlight.set(fingerprint, now + fingerprintInFlightTtlMs);
    }

    return { acquired: true };
  }

  function finish({ requestId, fingerprint, result, persist = true }) {
    const now = Date.now();
    if (requestId) {
      inFlight.delete(requestId);
      if (persist) {
        completed.set(requestId, {
          result,
          expiresAt: now + completedTtlMs,
        });
      }
    }
    if (fingerprint) {
      inFlight.delete(fingerprint);
    }
  }

  function release({ requestId, fingerprint }) {
    if (requestId) inFlight.delete(requestId);
    if (fingerprint) inFlight.delete(fingerprint);
  }

  return {
    buildFingerprint,
    acquire,
    finish,
    release,
  };
}

const defaultIdempotencyStore = createIdempotencyStore();

module.exports = {
  createIdempotencyStore,
  defaultIdempotencyStore,
};
