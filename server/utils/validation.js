const { ethers } = require("ethers");

function isValidTxHash(value) {
  return typeof value === "string" && /^0x[a-fA-F0-9]{64}$/.test(value.trim());
}

function validateTransferInput(body = {}, headerIdempotencyKey = "") {
  const errors = [];
  const receiver = typeof body.receiver === "string" ? body.receiver.trim() : "";
  const purpose = typeof body.purpose === "string" ? body.purpose.trim() : "";
  const rawAmount = body.amount;
  const rawRequestId =
    (typeof headerIdempotencyKey === "string" && headerIdempotencyKey.trim()) ||
    (typeof body.requestId === "string" ? body.requestId.trim() : "");

  if (!receiver || !ethers.isAddress(receiver)) {
    errors.push("receiver must be a valid Ethereum address (0x...)");
  }

  let amountWei = null;
  let amountEthString = "";
  if (rawAmount === undefined || rawAmount === null || String(rawAmount).trim() === "") {
    errors.push("amount is required");
  } else {
    amountEthString = String(rawAmount).trim();
    if (!/^\d+(\.\d{1,18})?$/.test(amountEthString)) {
      errors.push("amount must be a positive decimal ETH value (up to 18 decimals)");
    } else {
      try {
        amountWei = ethers.parseEther(amountEthString);
        if (amountWei <= 0n) {
          errors.push("amount must be greater than zero");
        }
      } catch {
        errors.push("amount could not be parsed as ETH");
      }
    }
  }

  if (!purpose) {
    errors.push("purpose is required");
  } else if (purpose.length > 500) {
    errors.push("purpose must be 500 characters or fewer");
  }

  if (rawRequestId && !/^[a-zA-Z0-9_-]{8,128}$/.test(rawRequestId)) {
    errors.push("requestId / Idempotency-Key must be 8-128 alphanumeric, dash, or underscore characters");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: {
      receiver: ethers.getAddress(receiver),
      amountEth: amountEthString,
      amountWei,
      purpose,
      requestId: rawRequestId || null,
    },
  };
}

module.exports = {
  isValidTxHash,
  validateTransferInput,
};
