const { isDbConnected } = require("../config/db");
const DefaultAlert = require("../models/Alert");

exports.getAlerts = async (req, res) => {
  const locals = req.app?.locals || {};
  const dbConnected =
    typeof locals.isDbConnected === "function"
      ? locals.isDbConnected
      : isDbConnected;
  const Alert = locals.AlertModel || DefaultAlert;

  if (!dbConnected()) {
    return res.status(503).json({
      success: false,
      message: "Database is not connected. Cannot load alerts.",
    });
  }

  try {
    const alerts = await Alert.find().sort({ createdAt: -1 }).limit(20);
    return res.json({
      success: true,
      alerts,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};
