const { isDbConnected } = require("../config/db");
const DefaultTransaction = require("../models/Transaction");

function getDeps(req) {
  const locals = req.app?.locals || {};
  return {
    dbConnected:
      typeof locals.isDbConnected === "function"
        ? locals.isDbConnected
        : isDbConnected,
    Transaction: locals.TransactionModel || DefaultTransaction,
  };
}

function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

exports.getDashboardStats = async (req, res) => {
  const { dbConnected, Transaction } = getDeps(req);

  if (!dbConnected()) {
    return res.status(503).json({
      success: false,
      message: "Database is not connected. Cannot load dashboard statistics.",
    });
  }

  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setUTCHours(0, 0, 0, 0);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

    const [allowed, blocked, ownerActions, recentDocs] = await Promise.all([
      Transaction.countDocuments({ status: "ALLOWED" }),
      Transaction.countDocuments({ status: { $in: ["BLOCKED", "AUTO_FREEZE"] } }),
      Transaction.countDocuments({ status: "OWNER_ACTION" }),
      Transaction.find({ createdAt: { $gte: sevenDaysAgo } }).sort({
        createdAt: 1,
      }),
    ]);

    const spendingMap = new Map();
    const riskBuckets = new Map();
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setUTCDate(sevenDaysAgo.getUTCDate() + i);
      const key = dayKey(d);
      spendingMap.set(key, 0);
      riskBuckets.set(key, []);
    }

    for (const tx of recentDocs) {
      const key = dayKey(tx.createdAt || Date.now());
      if (!spendingMap.has(key)) continue;

      if (tx.status === "ALLOWED" && tx.amount) {
        const numeric = Number(tx.amount);
        if (Number.isFinite(numeric)) {
          spendingMap.set(key, spendingMap.get(key) + numeric);
        }
      }

      if (typeof tx.risk === "number" && Number.isFinite(tx.risk)) {
        riskBuckets.get(key).push(tx.risk);
      }
    }

    const dailySpending = Array.from(spendingMap.entries()).map(
      ([day, amount]) => ({
        day: day.slice(5),
        date: day,
        amount: Number(amount.toFixed(6)),
      })
    );

    const threatTrend = Array.from(riskBuckets.entries()).map(
      ([day, scores]) => ({
        time: day.slice(5),
        date: day,
        risk:
          scores.length > 0
            ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
            : 0,
      })
    );

    return res.json({
      success: true,
      total: allowed + blocked + ownerActions,
      allowed,
      blocked,
      ownerActions,
      dailySpending,
      threatTrend,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};
