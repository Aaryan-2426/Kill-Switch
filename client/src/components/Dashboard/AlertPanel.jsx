import { useEffect, useState } from "react";
import { getAlerts } from "../../services/alertService";
import { getApiErrorMessage } from "../../services/api";
import { useWallet } from "../../context/WalletContext";

function AlertPanel() {
  const { refreshKey } = useWallet();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadAlerts() {
      setLoading(true);
      setError(null);
      try {
        const data = await getAlerts();
        if (active) setAlerts(data.alerts || []);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, "Unable to load alerts"));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAlerts();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
      <h2 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent mb-4">
        Alerts
      </h2>

      {loading ? (
        <p className="text-gray-400 text-sm">Loading alerts...</p>
      ) : error ? (
        <p className="text-red-400 text-sm">{error}</p>
      ) : alerts.length === 0 ? (
        <p className="text-gray-400 text-sm">No security alerts recorded.</p>
      ) : (
        <div className="space-y-4">
          {alerts.map((alert, index) => (
            <div
              key={alert._id || `${alert.level}-${index}`}
              className="border-b border-zinc-800 pb-3"
            >
              <p className="text-red-400 font-bold text-sm">{alert.level}</p>
              <p className="text-gray-300 text-sm">{alert.message}</p>
              <p className="text-xs text-gray-500 mt-1">
                {alert.createdAt ? new Date(alert.createdAt).toLocaleString() : "--"}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default AlertPanel;
