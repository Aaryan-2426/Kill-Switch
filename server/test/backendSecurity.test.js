const test = require("node:test");
const assert = require("node:assert/strict");
const { ethers } = require("ethers");

const { createApp } = require("../app");
const { createAuthService } = require("../middleware/auth");
const { createIdempotencyStore } = require("../utils/idempotency");
const { classifyTransferReceipt } = require("../utils/contractEvents");

const AGENT_WALLET_IFACE = new ethers.Interface([
  "function owner() view returns (address)",
  "function aiAgent() view returns (address)",
  "function frozen() view returns (bool)",
  "function autoFreezeEnabled() view returns (bool)",
  "function dailyLimit() view returns (uint256)",
  "function getCurrentSpentToday() view returns (uint256)",
  "function getRemainingDailyLimit() view returns (uint256)",
  "function getAllowedWallets() view returns (address[])",
  "function allowlist(address) view returns (bool)",
  "function secureTransfer(address,uint256) returns (bool)",
  "function freeze()",
  "function unfreeze()",
  "function changeLimit(uint256)",
  "event WalletFrozen(address indexed triggeredBy)",
  "event WalletUnfrozen(address indexed owner)",
  "event DailyLimitChanged(uint256 newLimitWei)",
  "event AllowedWalletAdded(address indexed wallet)",
  "event TransferExecuted(address indexed to, uint256 amount)",
  "event TransferBlocked(address indexed to, uint256 amount, string reason)",
  "event PolicyViolation(address indexed triggeredBy, address indexed to, uint256 amount, string reason)",
]);

const CONTRACT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const OTHER_CONTRACT = "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512";
const API_TOKEN = "test-machine-secret-token-12345";

function createMemoryModel(records = []) {
  return {
    records,
    async findOne(query) {
      return (
        records.find((r) =>
          Object.entries(query).every(([k, v]) => r[k] === v)
        ) || null
      );
    },
    async create(doc) {
      const created = {
        _id: `id-${records.length + 1}`,
        createdAt: new Date(),
        ...doc,
      };
      records.push(created);
      return created;
    },
    find() {
      return {
        sort() {
          return {
            async limit(n) {
              return records.slice(0, n);
            },
          };
        },
      };
    },
    async countDocuments() {
      return records.length;
    },
  };
}

function encodeLog(eventName, args) {
  const encoded = AGENT_WALLET_IFACE.encodeEventLog(
    AGENT_WALLET_IFACE.getEvent(eventName),
    args
  );
  return {
    address: CONTRACT_ADDRESS,
    topics: encoded.topics,
    data: encoded.data,
  };
}

async function startTestServer(overrides = {}) {
  const ownerWallet = ethers.Wallet.createRandom();
  const agentWallet = ethers.Wallet.createRandom();
  const allowedWallet = ethers.Wallet.createRandom();
  const strangerWallet = ethers.Wallet.createRandom();

  const state = {
    frozen: false,
    allowlist: new Set([allowedWallet.address]),
    dailyLimitWei: ethers.parseEther("10"),
    spentTodayWei: 0n,
    contractBalanceWei: ethers.parseEther("20"),
    ownerActionCalls: 0,
    transferCalls: 0,
    txByHash: new Map(),
    receiptByHash: new Map(),
    nextTransferBehavior: null,
  };

  const blockchainClient = overrides.blockchainClient || {
    configured: true,
    hasAgentSigner: true,
    rpcUrl: "http://127.0.0.1:8545",
    contractAddress: CONTRACT_ADDRESS,
    reason: null,
    provider: {
      async getBalance() {
        return state.contractBalanceWei;
      },
      async getNetwork() {
        return { chainId: 31337n };
      },
      async getTransaction(hash) {
        return state.txByHash.get(hash) || null;
      },
      async getTransactionReceipt(hash) {
        return state.receiptByHash.get(hash) || null;
      },
    },
    readContract: {
      interface: AGENT_WALLET_IFACE,
      async owner() {
        return ownerWallet.address;
      },
      async aiAgent() {
        return agentWallet.address;
      },
      async frozen() {
        return state.frozen;
      },
      async autoFreezeEnabled() {
        return true;
      },
      async dailyLimit() {
        return state.dailyLimitWei;
      },
      async getCurrentSpentToday() {
        return state.spentTodayWei;
      },
      async getRemainingDailyLimit() {
        return state.dailyLimitWei - state.spentTodayWei;
      },
      async getAllowedWallets() {
        return Array.from(state.allowlist);
      },
      async allowlist(addr) {
        return state.allowlist.has(addr);
      },
      async freeze() {
        state.ownerActionCalls += 1;
        throw new Error("Server must never call freeze()");
      },
      async unfreeze() {
        state.ownerActionCalls += 1;
        throw new Error("Server must never call unfreeze()");
      },
      async changeLimit() {
        state.ownerActionCalls += 1;
        throw new Error("Server must never call changeLimit()");
      },
    },
    agentContract: {
      interface: AGENT_WALLET_IFACE,
      async secureTransfer(to, amountWei) {
        state.transferCalls += 1;
        if (state.nextTransferBehavior) {
          return state.nextTransferBehavior(to, amountWei);
        }
        const hash = `0x${state.transferCalls.toString(16).padStart(64, "a")}`;
        return {
          hash,
          async wait() {
            return {
              hash,
              status: 1,
              logs: [encodeLog("TransferExecuted", [to, amountWei])],
            };
          },
        };
      },
    },
  };

  const authService = createAuthService({
    sessionSecret: "test-session-secret",
    nonceTtlMs: overrides.nonceTtlMs || 60_000,
  });
  const requireAuth = authService.createRequireAuth(() => API_TOKEN);
  const txRecords = [];
  const logRecords = [];
  const alertRecords = [];

  const app = createApp({
    authService,
    requireAuth,
    blockchainClient,
    idempotencyStore: createIdempotencyStore(),
    geminiEvaluator:
      overrides.geminiEvaluator ||
      (async () => ({
        decision: "ALLOW",
        risk: 10,
        reason: "Mocked AI approval for security test",
        source: "gemini",
        blockedBy: null,
        label: "Allowed by AI",
        model: "gemini-3.5-flash-lite",
      })),
    isDbConnected: () =>
      overrides.dbConnected !== undefined ? overrides.dbConnected : true,
    TransactionModel: createMemoryModel(txRecords),
    LogModel: createMemoryModel(logRecords),
    AlertModel: createMemoryModel(alertRecords),
    enableRateLimit: false,
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    state,
    txRecords,
    logRecords,
    alertRecords,
    ownerWallet,
    agentWallet,
    allowedWallet,
    strangerWallet,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function loginWithWallet(baseUrl, wallet) {
  const chRes = await fetch(`${baseUrl}/api/auth/challenge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: wallet.address }),
  });
  const ch = await chRes.json();
  assert.equal(chRes.status, 200);

  const signature = await wallet.signMessage(ch.message);
  const verifyRes = await fetch(`${baseUrl}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      address: wallet.address,
      nonce: ch.nonce,
      signature,
    }),
  });
  const verified = await verifyRes.json();
  return { res: verifyRes, data: verified, challenge: ch, signature };
}

test("old owner routes always return 403 and never sign on the server", async () => {
  const ctx = await startTestServer();
  try {
    const endpoints = [
      "/api/freeze/freeze",
      "/api/freeze/unfreeze",
      "/api/policy/update",
      "/api/policy/limit",
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${ctx.baseUrl}${ep}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 50 }),
      });
      assert.equal(res.status, 403, `Expected 403 for ${ep}`);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.match(data.message, /MetaMask/i);
    }
    assert.equal(ctx.state.ownerActionCalls, 0);
  } finally {
    await ctx.close();
  }
});

test("rejects missing and wrong auth on protected endpoints", async () => {
  const ctx = await startTestServer();
  try {
    const noAuth = await fetch(`${ctx.baseUrl}/api/agent/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        receiver: ctx.allowedWallet.address,
        amount: "1",
        purpose: "Invoice",
      }),
    });
    assert.equal(noAuth.status, 401);

    const badToken = await fetch(`${ctx.baseUrl}/api/agent/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer totally-wrong-token",
      },
      body: JSON.stringify({
        receiver: ctx.allowedWallet.address,
        amount: "1",
        purpose: "Invoice",
      }),
    });
    assert.equal(badToken.status, 401);

    const noAuthTx = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ txHash: `0x${"1".repeat(64)}` }),
    });
    assert.equal(noAuthTx.status, 401);
    assert.equal(ctx.state.transferCalls, 0);
  } finally {
    await ctx.close();
  }
});

test("MetaMask signature login enforces role, nonce replay protection, expiry, and logout", async () => {
  const ctx = await startTestServer({ nonceTtlMs: 200 });
  try {
    // Unauthorized stranger wallet rejected
    const strangerLogin = await loginWithWallet(ctx.baseUrl, ctx.strangerWallet);
    assert.equal(strangerLogin.res.status, 403);

    // Valid owner wallet login succeeds and never leaks API_AUTH_TOKEN
    const ownerLogin = await loginWithWallet(ctx.baseUrl, ctx.ownerWallet);
    assert.equal(ownerLogin.res.status, 200);
    assert.equal(ownerLogin.data.user.role, "owner");
    assert.notEqual(ownerLogin.data.token, API_TOKEN);

    // Replaying the same nonce/signature fails with 401
    const replayRes = await fetch(`${ctx.baseUrl}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: ctx.ownerWallet.address,
        nonce: ownerLogin.challenge.nonce,
        signature: ownerLogin.signature,
      }),
    });
    assert.equal(replayRes.status, 401);

    // Session token works for /api/auth/me then fails after logout
    const meRes = await fetch(`${ctx.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${ownerLogin.data.token}` },
    });
    assert.equal(meRes.status, 200);

    const logoutRes = await fetch(`${ctx.baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerLogin.data.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const meAfterLogout = await fetch(`${ctx.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${ownerLogin.data.token}` },
    });
    assert.equal(meAfterLogout.status, 401);

    // Expired nonce fails with 401
    const chRes = await fetch(`${ctx.baseUrl}/api/auth/challenge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: ctx.ownerWallet.address }),
    });
    const ch = await chRes.json();
    const sig = await ctx.ownerWallet.signMessage(ch.message);
    await new Promise((r) => setTimeout(r, 260));

    const expiredRes = await fetch(`${ctx.baseUrl}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: ctx.ownerWallet.address,
        nonce: ch.nonce,
        signature: sig,
      }),
    });
    assert.equal(expiredRes.status, 401);
  } finally {
    await ctx.close();
  }
});

test("rejects fake, wrong-contract, non-owner, reverted, and duplicate tx hashes on POST /api/transactions", async () => {
  const ctx = await startTestServer();
  try {
    const authHeaders = {
      "Content-Type": "application/json",
      "x-api-key": API_TOKEN,
    };

    // Malformed hash
    let res = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ txHash: "0xnotreal" }),
    });
    assert.equal(res.status, 400);

    // Nonexistent hash
    const missingHash = `0x${"2".repeat(64)}`;
    res = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ txHash: missingHash }),
    });
    assert.equal(res.status, 404);

    // Reverted tx
    const revertedHash = `0x${"3".repeat(64)}`;
    ctx.state.txByHash.set(revertedHash, {
      hash: revertedHash,
      to: CONTRACT_ADDRESS,
      from: ctx.ownerWallet.address,
    });
    ctx.state.receiptByHash.set(revertedHash, { status: 0, logs: [] });
    res = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ txHash: revertedHash }),
    });
    assert.equal(res.status, 400);

    // Wrong contract address
    const wrongContractHash = `0x${"4".repeat(64)}`;
    ctx.state.txByHash.set(wrongContractHash, {
      hash: wrongContractHash,
      to: OTHER_CONTRACT,
      from: ctx.ownerWallet.address,
    });
    ctx.state.receiptByHash.set(wrongContractHash, {
      status: 1,
      logs: [encodeLog("WalletFrozen", [ctx.ownerWallet.address])],
    });
    res = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ txHash: wrongContractHash }),
    });
    assert.equal(res.status, 400);

    // Non-owner sender
    const nonOwnerHash = `0x${"5".repeat(64)}`;
    ctx.state.txByHash.set(nonOwnerHash, {
      hash: nonOwnerHash,
      to: CONTRACT_ADDRESS,
      from: ctx.strangerWallet.address,
    });
    ctx.state.receiptByHash.set(nonOwnerHash, {
      status: 1,
      logs: [encodeLog("WalletFrozen", [ctx.strangerWallet.address])],
    });
    res = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ txHash: nonOwnerHash }),
    });
    assert.equal(res.status, 403);

    // No recognized owner action event
    const noEventHash = `0x${"6".repeat(64)}`;
    ctx.state.txByHash.set(noEventHash, {
      hash: noEventHash,
      to: CONTRACT_ADDRESS,
      from: ctx.ownerWallet.address,
    });
    ctx.state.receiptByHash.set(noEventHash, { status: 1, logs: [] });
    res = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ txHash: noEventHash }),
    });
    assert.equal(res.status, 400);

    // Valid owner freeze tx — server MUST ignore client-supplied action/description
    const validHash = `0x${"7".repeat(64)}`;
    ctx.state.txByHash.set(validHash, {
      hash: validHash,
      to: CONTRACT_ADDRESS,
      from: ctx.ownerWallet.address,
    });
    ctx.state.receiptByHash.set(validHash, {
      status: 1,
      blockNumber: 42,
      logs: [encodeLog("WalletFrozen", [ctx.ownerWallet.address])],
    });
    res = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        txHash: validHash,
        action: "SPOOFED_ACTION",
        description: "fake client text",
      }),
    });
    assert.equal(res.status, 201);
    const saved = await res.json();
    assert.equal(saved.transaction.action, "FREEZE");
    assert.equal(saved.transaction.verifiedOnChain, true);
    assert.doesNotMatch(saved.transaction.description, /fake client text/);

    // Duplicate logging of the same txHash rejected with 409
    const dupRes = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ txHash: validHash }),
    });
    assert.equal(dupRes.status, 409);
  } finally {
    await ctx.close();
  }
});

test("prevents duplicate transfer requests sequentially and concurrently", async () => {
  const ctx = await startTestServer();
  try {
    const auth = await loginWithWallet(ctx.baseUrl, ctx.agentWallet);
    assert.equal(auth.res.status, 200);
    assert.equal(auth.data.user.role, "agent");

    ctx.state.nextTransferBehavior = async (to, amountWei) => {
      await new Promise((r) => setTimeout(r, 80));
      const hash = `0x${"b".repeat(64)}`;
      return {
        hash,
        async wait() {
          return {
            hash,
            status: 1,
            logs: [encodeLog("TransferExecuted", [to, amountWei])],
          };
        },
      };
    };

    const payload = {
      receiver: ctx.allowedWallet.address,
      amount: "1",
      purpose: "Vendor invoice payment",
    };

    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${auth.data.token}`,
      "Idempotency-Key": "req-duplicate-test-001",
    };

    // Concurrent race — exactly one must succeed, one must be 409
    const [r1, r2] = await Promise.all([
      fetch(`${ctx.baseUrl}/api/agent/analyze`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      }),
      fetch(`${ctx.baseUrl}/api/agent/analyze`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);
    assert.equal(ctx.state.transferCalls, 1);

    // Subsequent replay after completion also returns 409
    const r3 = await fetch(`${ctx.baseUrl}/api/agent/analyze`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    assert.equal(r3.status, 409);
    assert.equal(ctx.state.transferCalls, 1);
  } finally {
    await ctx.close();
  }
});

test("classifies receipt.status === 1 with TransferBlocked + WalletFrozen events as BLOCKED (auto-frozen)", async () => {
  const ctx = await startTestServer();
  try {
    // Simulate a race where pre-check passed, then the contract blocked & auto-froze
    // without reverting (receipt.status === 1).
    ctx.state.nextTransferBehavior = async (to, amountWei) => {
      const hash = `0x${"c".repeat(64)}`;
      return {
        hash,
        async wait() {
          return {
            hash,
            status: 1,
            logs: [
              encodeLog("PolicyViolation", [
                ctx.agentWallet.address,
                to,
                amountWei,
                "Daily limit exceeded",
              ]),
              encodeLog("TransferBlocked", [
                to,
                amountWei,
                "Daily limit exceeded",
              ]),
              encodeLog("WalletFrozen", [CONTRACT_ADDRESS]),
            ],
          };
        },
      };
    };

    const res = await fetch(`${ctx.baseUrl}/api/agent/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_TOKEN,
        "Idempotency-Key": "req-blocked-onchain-001",
      },
      body: JSON.stringify({
        receiver: ctx.allowedWallet.address,
        amount: "1",
        purpose: "Legitimate vendor invoice",
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, false);
    assert.equal(data.outcome, "BLOCKED");
    assert.equal(data.autoFrozen, true);
    assert.equal(ctx.txRecords[0].status, "AUTO_FREEZE");
    assert.equal(ctx.txRecords[0].verifiedOnChain, true);

    // Direct helper check for ALLOWED vs BLOCKED receipts with status === 1
    const allowedCheck = classifyTransferReceipt(
      AGENT_WALLET_IFACE,
      {
        status: 1,
        logs: [
          encodeLog("TransferExecuted", [
            ctx.allowedWallet.address,
            ethers.parseEther("1"),
          ]),
        ],
      },
      CONTRACT_ADDRESS
    );
    assert.equal(allowedCheck.outcome, "ALLOWED");
    assert.equal(allowedCheck.autoFrozen, false);
  } finally {
    await ctx.close();
  }
});

test("returns 503 instead of fake data when DB or blockchain is unavailable", async () => {
  const ctx = await startTestServer({
    dbConnected: false,
    blockchainClient: {
      configured: false,
      hasAgentSigner: false,
      reason: "RPC_URL not set",
    },
  });
  try {
    for (const ep of [
      "/api/transactions",
      "/api/alerts",
      "/api/logs",
      "/api/dashboard",
      "/api/wallet",
      "/api/policy",
      "/api/transactions/onchain",
    ]) {
      const res = await fetch(`${ctx.baseUrl}${ep}`);
      assert.equal(res.status, 503, `Expected 503 for ${ep}`);
    }
  } finally {
    await ctx.close();
  }
});

test("validates transfer inputs strictly", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/agent/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_TOKEN,
      },
      body: JSON.stringify({
        receiver: "Vendor Wallet",
        amount: "-5",
        purpose: "",
      }),
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.errors.length >= 3, true);
    assert.equal(ctx.state.transferCalls, 0);
  } finally {
    await ctx.close();
  }
});
