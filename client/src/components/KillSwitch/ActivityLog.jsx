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
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 shadow-lg">
      <h2 className="text-xl font-semibold mb-6">
        Recent Activity & Security Logs
      </h2>

      {loading ? (
        <p className="text-gray-400 text-sm">Loading activity logs...</p>
      ) : error ? (
        <p className="text-red-400 text-sm">{error}</p>
      ) : (
        <table className="w-full">
          <thead>
            <tr className="border-b border-zinc-700 text-left text-sm text-gray-300">
              <th className="py-3">Time</th>
              <th>Action</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td colSpan="3" className="text-center py-6 text-gray-400">
                  No activity logs recorded yet
                </td>
              </tr>
            ) : (
              logs.map((log, index) => (
                <tr
                  key={log._id || `${log.action}-${index}`}
                  className="border-b border-zinc-800 hover:bg-zinc-800 transition text-sm"
                >
                  <td className="py-4 text-gray-400">
                    {log.createdAt
                      ? new Date(log.createdAt).toLocaleString()
                      : "--"}
                  </td>
                  <td className="font-semibold text-cyan-400">{log.action}</td>
                  <td>{log.description}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default ActivityLog;
