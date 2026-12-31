const express = require("express");
const router = express.Router();

const {
  getTransactions,
  getOnChainEvents,
  saveTransaction,
} = require("../controllers/transactionController");

function resolveRequireAuth(req, res, next) {
  const mw = req.app?.locals?.requireAuth;
  return mw(req, res, next);
}

router.get("/", getTransactions);
router.get("/onchain", getOnChainEvents);
router.post("/", resolveRequireAuth, saveTransaction);

module.exports = router;
