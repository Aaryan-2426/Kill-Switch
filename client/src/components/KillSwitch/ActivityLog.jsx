import { useEffect, useState } from "react";
import { getLogs } from "../../services/logService";

function ActivityLog() {
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    async function loadLogs() {
      try {
        const data = await getLogs();
        if (data && data.logs) {
          setLogs(data.logs);
        }
      } catch (err) {
        console.log(err);
      }
    }
    loadLogs();
  }, []);

  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 shadow-lg">
      <h2 className="text-xl font-semibold mb-6">
        Recent Activity & Security Logs
      </h2>

      <table className="w-full">
        <thead>
          <tr className="border-b border-zinc-700">
            <th className="text-left py-3">Time</th>
            <th className="text-left">Action</th>
            <th className="text-left">Description</th>
          </tr>
        </thead>

        <tbody>
          {logs.length === 0 ? (
            <tr>
              <td colSpan="3" className="text-center py-6 text-gray-400">No activity logs recorded</td>
            </tr>
          ) : (
            logs.map((log, index) => (
              <tr
                key={index}
                className="border-b border-zinc-800 hover:bg-zinc-800 transition"
              >
                <td className="py-4 text-gray-400">{new Date(log.createdAt || Date.now()).toLocaleTimeString()}</td>
                <td className="font-semibold text-cyan-400">{log.action}</td>
                <td>{log.description}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default ActivityLog;