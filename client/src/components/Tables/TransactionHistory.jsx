import { useEffect, useState } from "react";
import {
  getTransactions,
  getOnChainEvents,
} from "../../services/transactionService";
import { getApiErrorMessage } from "../../services/api";
import { useWallet } from "../../context/WalletContext";
import { shortenAddress } from "../../contracts/agentWalletAbi";

function statusBadge(action, status) {
  if (action === "AI_BLOCKED") {
    return { text: "Blocked by AI", cls: "bg-purple-600 text-white" };
  }
  if (action === "AUTO_FREEZE" || status === "AUTO_FREEZE") {
    return { text: "Auto-Frozen", cls: "bg-red-600 text-white" };
  }
  if (action === "FREEZE") {
    return { text: "Freeze", cls: "bg-red-700 text-white" };
  }
  if (action === "UNFREEZE") {
    return { text: "Unfreeze", cls: "bg-green-600 text-white" };
  }
  if (status === "BLOCKED" || action === "BLOCKED") {
    return { text: "Blocked", cls: "bg-amber-600 text-black" };
  }
  if (status === "ALLOWED" || action === "TRANSFER") {
    return { text: "Allowed", cls: "bg-cyan-600 text-white" };
  }
  if (status === "VIOLATION") {
    return { text: "Violation", cls: "bg-red-500 text-white" };
  }
  if (status === "DEPOSIT") {
    return { text: "Deposit", cls: "bg-emerald-600 text-white" };
  }
  return { text: action || status || "Event", cls: "bg-zinc-700 text-white" };
}

function TransactionHistory() {
  const { refreshKey } = useWallet();
  const [view, setView] = useState("db"); // "db" | "chain"
  const [transactions, setTransactions] = useState([]);
  const [chainEvents, setChainEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (view === "db") {
          const res = await getTransactions();
          if (active) setTransactions(res.transactions || []);
        } else {
          const res = await getOnChainEvents();
          if (active) setChainEvents(res.events || []);
        }
      } catch (err) {
        if (active) {
          setError(getApiErrorMessage(err, "Unable to load history"));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [view, refreshKey]);

  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 shadow-lg">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <h2 className="text-2xl font-bold">Transaction History</h2>
        <div className="flex gap-2">
          <button
            onClick={() => setView("db")}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
              view === "db"
                ? "bg-cyan-600 text-white"
                : "bg-zinc-800 text-gray-300 hover:bg-zinc-700"
            }`}
          >
            Database Records
          </button>
          <button
            onClick={() => setView("chain")}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
              view === "chain"
                ? "bg-cyan-600 text-white"
                : "bg-zinc-800 text-gray-300 hover:bg-zinc-700"
            }`}
          >
            On-Chain Events
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-gray-400 text-sm py-6">Loading...</p>
      ) : error ? (
        <p className="text-red-400 text-sm py-6">{error}</p>
      ) : view === "db" ? (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-zinc-700 text-left text-sm text-gray-300">
                <th className="py-3">Time</th>
                <th>Description</th>
                <th>Tx Hash</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan="4" className="text-center py-6 text-gray-400">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                transactions.map((tx, index) => {
                  const badge = statusBadge(tx.action, tx.status);
                  return (
                    <tr
                      key={tx._id || `${tx.txHash}-${index}`}
                      className="border-b border-zinc-800 hover:bg-zinc-800/60 text-sm"
                    >
                      <td className="py-4 text-gray-400">
                        {tx.createdAt
                          ? new Date(tx.createdAt).toLocaleString()
                          : "--"}
                      </td>
                      <td className="font-medium pr-4">{tx.description}</td>
                      <td className="text-cyan-400 font-mono" title={tx.txHash || ""}>
                        {tx.txHash ? shortenAddress(tx.txHash) : "--"}
                      </td>
                      <td>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold ${badge.cls}`}
                        >
                          {badge.text}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-zinc-700 text-left text-sm text-gray-300">
                <th className="py-3">Block</th>
                <th>Event</th>
                <th>Details</th>
                <th>Tx Hash</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {chainEvents.length === 0 ? (
                <tr>
                  <td colSpan="5" className="text-center py-6 text-gray-400">
                    No contract events found in lookback window.
                  </td>
                </tr>
              ) : (
                chainEvents.map((evt, index) => {
                  const badge = statusBadge(evt.event, evt.status);
                  return (
                    <tr
                      key={`${evt.txHash}-${evt.logIndex}-${index}`}
                      className="border-b border-zinc-800 hover:bg-zinc-800/60 text-sm"
                    >
                      <td className="py-4 text-gray-400">#{evt.blockNumber}</td>
                      <td className="font-semibold text-cyan-300">{evt.event}</td>
                      <td className="font-mono text-xs text-gray-300 max-w-md break-all pr-4">
                        {JSON.stringify(evt.args)}
                      </td>
                      <td className="font-mono text-cyan-400" title={evt.txHash}>
                        {shortenAddress(evt.txHash)}
                      </td>
                      <td>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold ${badge.cls}`}
                        >
                          {badge.text}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default TransactionHistory;
