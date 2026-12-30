const Alert = require("../models/Alert");

let memoryAlerts = [
  { level: "HIGH", message: "AI blocked suspicious transaction: Unauthorized recipient address detected", createdAt: new Date(Date.now() - 3600000 * 3) },
  { level: "MEDIUM", message: "Daily transaction volume approaching 80% threshold", createdAt: new Date(Date.now() - 3600000 * 10) },
  { level: "LOW", message: "Security policy updated by owner wallet", createdAt: new Date(Date.now() - 3600000 * 24) }
];

exports.getAlerts = async (req, res) => {
    try {
        const alerts = await Alert.find().sort({ createdAt: -1 }).limit(10);
        res.json({
            success: true,
            alerts: alerts.length ? alerts : memoryAlerts
        });
    } catch (err) {
        res.json({
            success: true,
            alerts: memoryAlerts
        });
    }
};