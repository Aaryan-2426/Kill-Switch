const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["ALLOWED", "BLOCKED", "AUTO_FREEZE", "OWNER_ACTION"],
      default: "OWNER_ACTION",
    },
    description: {
      type: String,
      required: true,
    },
    txHash: {
      type: String,
      default: "",
    },
    to: {
      type: String,
      default: "",
    },
    amount: {
      type: String,
      default: "",
    },
    risk: {
      type: Number,
      default: null,
    },
    reason: {
      type: String,
      default: "",
    },
    actor: {
      type: String,
      default: "",
    },
    requestId: {
      type: String,
      unique: true,
      sparse: true,
    },
    verifiedOnChain: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Transaction", transactionSchema);
