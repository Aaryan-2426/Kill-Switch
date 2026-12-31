import { useEffect, useState } from "react";
import { getLogs } from "../../services/logService";
import { getApiErrorMessage } from "../../services/api";
import { useWallet } from "../../context/WalletContext";

function ActivityLog() {
  const { refreshKey } = useWallet();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadLogs() {
      setLoading(true);
      setError(null);
      try {
        const data = await getLogs();
        if (active) setLogs(data.logs || []);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, "Unable to load logs"));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadLogs();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
      <h2 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent mb-4">
        Recent Activity
      </h2>

      {loading ? (
        <p className="text-gray-400 text-sm">Loading activity...</p>
      ) : error ? (
        <p className="text-red-400 text-sm">{error}</p>
      ) : logs.length === 0 ? (
        <p className="text-gray-400 text-sm">No activity logs recorded yet.</p>
      ) : (
        <div className="space-y-4">
          {logs.map((log, index) => (
            <div
              key={log._id || `${log.action}-${index}`}
              className="border-b border-zinc-800 pb-3"
            >
              <p className="font-semibold text-cyan-400 text-sm">{log.action}</p>
              <p className="text-gray-300 text-sm">{log.description}</p>
              <p className="text-xs text-gray-500 mt-1">
                {log.createdAt ? new Date(log.createdAt).toLocaleString() : "--"}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ActivityLog;
