const { isDbConnected } = require("../config/db");
const DefaultLog = require("../models/Log");

exports.getLogs = async (req, res) => {
  const locals = req.app?.locals || {};
  const dbConnected =
    typeof locals.isDbConnected === "function"
      ? locals.isDbConnected
      : isDbConnected;
  const Log = locals.LogModel || DefaultLog;

  if (!dbConnected()) {
    return res.status(503).json({
      success: false,
      message: "Database is not connected. Cannot load activity logs.",
    });
  }

  try {
    const logs = await Log.find().sort({ createdAt: -1 }).limit(20);
    return res.json({
      success: true,
      logs,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};
