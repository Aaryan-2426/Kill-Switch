const { ethers } = require("ethers");

const OWNER_EVENT_ACTIONS = new Map([
  ["WalletFrozen", "FREEZE"],
  ["WalletUnfrozen", "UNFREEZE"],
  ["DailyLimitChanged", "POLICY_UPDATE"],
  ["AllowedWalletAdded", "ALLOWLIST_ADD"],
  ["AllowedWalletRemoved", "ALLOWLIST_REMOVE"],
  ["AgentChanged", "AGENT_UPDATE"],
  ["AutoFreezeToggled", "AUTO_FREEZE_TOGGLE"],
  ["EmergencyWithdrawal", "EMERGENCY_WITHDRAW"],
]);

function parseContractLogs(iface, logs = [], contractAddress = null) {
  const normalizedContract = contractAddress
    ? contractAddress.toLowerCase()
    : null;
  const parsedEvents = [];

  for (const log of logs) {
    if (
      normalizedContract &&
      log.address &&
      log.address.toLowerCase() !== normalizedContract
    ) {
      continue;
    }

    try {
      const parsed = iface.parseLog(log);
      if (parsed) {
        parsedEvents.push(parsed);
      }
    } catch {
      // Ignore logs that do not belong to AgentWallet ABI
    }
  }

  return parsedEvents;
}

/**
 * Classifies a secureTransfer transaction strictly from emitted contract events,
 * NEVER from receipt.status alone (a blocked transfer returns false and still
 * produces receipt.status === 1 so an automatic freeze can persist on-chain).
 */
function classifyTransferReceipt(iface, receipt, contractAddress = null) {
  if (!receipt || receipt.status !== 1) {
    return {
      outcome: "REVERTED",
      reason: "Transaction reverted on-chain",
      autoFrozen: false,
      to: null,
      amountWei: null,
      events: [],
    };
  }

  const parsedEvents = parseContractLogs(iface, receipt.logs, contractAddress);
  let executedEvent = null;
  let blockedEvent = null;
  let violationEvent = null;
  let autoFrozen = false;

  for (const evt of parsedEvents) {
    if (evt.name === "TransferExecuted") {
      executedEvent = evt;
    } else if (evt.name === "TransferBlocked") {
      blockedEvent = evt;
    } else if (evt.name === "PolicyViolation") {
      violationEvent = evt;
    } else if (evt.name === "WalletFrozen") {
      const triggeredBy = String(evt.args.triggeredBy || "").toLowerCase();
      if (
        !contractAddress ||
        triggeredBy === contractAddress.toLowerCase()
      ) {
        autoFrozen = true;
      }
    }
  }

  if (executedEvent) {
    return {
      outcome: "ALLOWED",
      reason: "Transfer executed on-chain",
      autoFrozen: false,
      to: executedEvent.args.to,
      amountWei: executedEvent.args.amount.toString(),
      events: parsedEvents.map((e) => e.name),
    };
  }

  if (blockedEvent) {
    return {
      outcome: "BLOCKED",
      reason: String(blockedEvent.args.reason || "Blocked by smart contract"),
      autoFrozen,
      to: blockedEvent.args.to,
      amountWei: blockedEvent.args.amount.toString(),
      violationReason: violationEvent
        ? String(violationEvent.args.reason)
        : null,
      events: parsedEvents.map((e) => e.name),
    };
  }

  return {
    outcome: "UNKNOWN",
    reason: "No TransferExecuted or TransferBlocked event found in receipt",
    autoFrozen,
    to: null,
    amountWei: null,
    events: parsedEvents.map((e) => e.name),
  };
}

function describeOwnerEvent(evt) {
  switch (evt.name) {
    case "WalletFrozen":
      return "Wallet frozen by owner on-chain";
    case "WalletUnfrozen":
      return "Wallet unfrozen by owner on-chain";
    case "DailyLimitChanged":
      return `Daily limit updated to ${ethers.formatEther(evt.args.newLimitWei)} ETH on-chain`;
    case "AllowedWalletAdded":
      return `Allowed wallet added on-chain: ${evt.args.wallet}`;
    case "AllowedWalletRemoved":
      return `Allowed wallet removed on-chain: ${evt.args.wallet}`;
    case "AgentChanged":
      return `Agent address updated on-chain: ${evt.args.newAgent}`;
    case "AutoFreezeToggled":
      return `On-chain auto-freeze ${evt.args.enabled ? "enabled" : "disabled"} by owner`;
    case "EmergencyWithdrawal":
      return `Emergency withdrawal of ${ethers.formatEther(evt.args.amount)} ETH to ${evt.args.to}`;
    default:
      return `${evt.name} confirmed on-chain`;
  }
}

/**
 * Verifies an owner action transaction hash directly against the blockchain.
 * Rejects missing receipts, reverted txs, wrong target contract, non-owner sender,
 * or transactions that did not emit a valid owner-action event.
 */
async function verifyOwnerActionTx({
  provider,
  contractAddress,
  ownerAddress,
  iface,
  txHash,
}) {
  if (!txHash || typeof txHash !== "string" || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    return { valid: false, status: 400, error: "Invalid transaction hash format" };
  }

  const [tx, receipt] = await Promise.all([
    provider.getTransaction(txHash),
    provider.getTransactionReceipt(txHash),
  ]);

  if (!tx || !receipt) {
    return { valid: false, status: 404, error: "Transaction not found or not yet mined on-chain" };
  }

  if (receipt.status !== 1) {
    return { valid: false, status: 400, error: "Transaction reverted on-chain" };
  }

  if (!tx.to || tx.to.toLowerCase() !== contractAddress.toLowerCase()) {
    return {
      valid: false,
      status: 400,
      error: "Transaction does not target the configured AgentWallet contract",
    };
  }

  if (!tx.from || tx.from.toLowerCase() !== ownerAddress.toLowerCase()) {
    return {
      valid: false,
      status: 403,
      error: "Transaction sender is not the AgentWallet owner",
    };
  }

  const parsedEvents = parseContractLogs(iface, receipt.logs, contractAddress);
  const matchingEvents = parsedEvents.filter((evt) =>
    OWNER_EVENT_ACTIONS.has(evt.name)
  );

  if (matchingEvents.length === 0) {
    return {
      valid: false,
      status: 400,
      error: "Transaction did not emit a recognized owner action event",
    };
  }

  const primaryEvent = matchingEvents[0];
  return {
    valid: true,
    txHash: tx.hash || txHash,
    actor: tx.from,
    blockNumber: receipt.blockNumber,
    action: OWNER_EVENT_ACTIONS.get(primaryEvent.name),
    description: describeOwnerEvent(primaryEvent),
    events: matchingEvents.map((e) => e.name),
  };
}

module.exports = {
  OWNER_EVENT_ACTIONS,
  parseContractLogs,
  classifyTransferReceipt,
  verifyOwnerActionTx,
};
