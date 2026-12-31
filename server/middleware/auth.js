const crypto = require("crypto");
const { ethers } = require("ethers");

const NONCE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createAuthService(options = {}) {
  const secret =
    options.sessionSecret ||
    process.env.SESSION_SECRET ||
    crypto.randomBytes(32).toString("hex");
  const nonceTtlMs = options.nonceTtlMs || NONCE_TTL_MS;
  const sessionTtlMs = options.sessionTtlMs || SESSION_TTL_MS;

  // Single-use nonce store for replay protection
  const nonces = new Map(); // nonce -> { address, message, expiresAt }
  // Revoked session token IDs
  const revokedJtis = new Map(); // jti -> expiresAt

  function prune(now = Date.now()) {
    for (const [nonce, entry] of nonces.entries()) {
      if (entry.expiresAt <= now) nonces.delete(nonce);
    }
    for (const [jti, exp] of revokedJtis.entries()) {
      if (exp <= now) revokedJtis.delete(jti);
    }
  }

  function signPayload(payloadObj) {
    const encoded = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
    const sig = crypto
      .createHmac("sha256", secret)
      .update(encoded)
      .digest("base64url");
    return `${encoded}.${sig}`;
  }

  function verifyToken(token) {
    if (typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(encoded)
      .digest("base64url");
    if (!safeEqual(sig, expectedSig)) return null;

    let payload;
    try {
      payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    } catch {
      return null;
    }

    const now = Date.now();
    prune(now);

    if (!payload || typeof payload.exp !== "number" || payload.exp <= now) {
      return null;
    }
    if (payload.jti && revokedJtis.has(payload.jti)) {
      return null;
    }

    return payload;
  }

  function createChallenge(address) {
    if (!address || typeof address !== "string" || !ethers.isAddress(address)) {
      return { valid: false, error: "A valid Ethereum address is required" };
    }

    const now = Date.now();
    prune(now);

    const checksumAddress = ethers.getAddress(address);
    const nonce = crypto.randomBytes(16).toString("hex");
    const expiresAt = now + nonceTtlMs;
    const expiresIso = new Date(expiresAt).toISOString();
    const message = [
      "Kill Switch AI — Wallet Authentication",
      `Address: ${checksumAddress}`,
      `Nonce: ${nonce}`,
      `Expires At: ${expiresIso}`,
      "Sign this message to authenticate. This does not trigger a blockchain transaction or cost gas.",
    ].join("\n");

    nonces.set(nonce, {
      address: checksumAddress,
      message,
      expiresAt,
    });

    return {
      valid: true,
      address: checksumAddress,
      nonce,
      message,
      expiresAt: expiresIso,
    };
  }

  function verifyChallenge({ address, signature, nonce }, roleResolver) {
    const now = Date.now();
    prune(now);

    if (!address || !ethers.isAddress(address)) {
      return { valid: false, status: 400, error: "Invalid Ethereum address" };
    }
    if (!nonce || typeof nonce !== "string") {
      return { valid: false, status: 400, error: "Missing login nonce" };
    }
    if (!signature || typeof signature !== "string") {
      return { valid: false, status: 400, error: "Missing wallet signature" };
    }

    const record = nonces.get(nonce);
    if (!record) {
      return { valid: false, status: 401, error: "Invalid, expired, or already-used nonce" };
    }

    // Consume nonce immediately (single-use replay protection)
    nonces.delete(nonce);

    if (record.expiresAt <= now) {
      return { valid: false, status: 401, error: "Login nonce expired" };
    }

    const expectedAddress = ethers.getAddress(address);
    if (record.address !== expectedAddress) {
      return { valid: false, status: 401, error: "Nonce does not match address" };
    }

    let recovered;
    try {
      recovered = ethers.verifyMessage(record.message, signature);
    } catch {
      return { valid: false, status: 401, error: "Invalid signature format" };
    }

    if (ethers.getAddress(recovered) !== expectedAddress) {
      return { valid: false, status: 401, error: "Signature verification failed" };
    }

    const role = roleResolver ? roleResolver(expectedAddress) : "user";
    if (!role) {
      return {
        valid: false,
        status: 403,
        error: "Wallet is not authorized (must be contract owner or configured agent)",
      };
    }

    const jti = crypto.randomBytes(16).toString("hex");
    const expiresAt = now + sessionTtlMs;
    const payload = {
      sub: expectedAddress,
      role,
      authType: "wallet-signature",
      jti,
      exp: expiresAt,
    };

    return {
      valid: true,
      token: signPayload(payload),
      user: {
        address: expectedAddress,
        role,
        authType: "wallet-signature",
        expiresAt: new Date(expiresAt).toISOString(),
      },
    };
  }

  function revokeToken(token) {
    const payload = verifyToken(token);
    if (payload && payload.jti) {
      revokedJtis.set(payload.jti, payload.exp);
      return true;
    }
    return false;
  }

  function extractBearerToken(req) {
    const authHeader = req.headers?.authorization || "";
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      return authHeader.slice(7).trim();
    }
    return "";
  }

  function createRequireAuth(getApiToken = () => (process.env.API_AUTH_TOKEN || "").trim()) {
    return function requireAuth(req, res, next) {
      const bearer = extractBearerToken(req);
      const apiKeyHeader =
        typeof req.headers?.["x-api-key"] === "string"
          ? req.headers["x-api-key"].trim()
          : "";
      const configuredApiToken = getApiToken();

      // 1. Check server-to-server API_AUTH_TOKEN (never exposed to frontend)
      const candidateApiKey = apiKeyHeader || bearer;
      if (configuredApiToken && candidateApiKey && safeEqual(candidateApiKey, configuredApiToken)) {
        req.auth = {
          address: "api-token",
          role: "service",
          authType: "api-token",
          expiresAt: null,
        };
        return next();
      }

      // 2. Check MetaMask wallet-signature session token
      if (bearer) {
        const payload = verifyToken(bearer);
        if (payload) {
          req.auth = {
            address: payload.sub,
            role: payload.role,
            authType: payload.authType,
            jti: payload.jti,
            expiresAt: new Date(payload.exp).toISOString(),
          };
          return next();
        }
      }

      return res.status(401).json({
        success: false,
        message: "Authentication required. Sign in with MetaMask or provide a valid API token.",
      });
    };
  }

  return {
    createChallenge,
    verifyChallenge,
    verifyToken,
    revokeToken,
    extractBearerToken,
    requireAuth: createRequireAuth(),
    createRequireAuth,
  };
}

const defaultAuthService = createAuthService();

module.exports = {
  createAuthService,
  defaultAuthService,
  requireAuth: defaultAuthService.requireAuth,
};
