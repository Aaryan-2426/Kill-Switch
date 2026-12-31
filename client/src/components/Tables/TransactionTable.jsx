import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { getTransactions } from "../../services/transactionService";
import { getApiErrorMessage } from "../../services/api";
import { useWallet } from "../../context/WalletContext";

function TransactionTable() {
  const { refreshKey } = useWallet();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadTransactions() {
      setLoading(true);
      setError(null);
      try {
        const data = await getTransactions();
        if (active) setTransactions((data.transactions || []).slice(0, 10));
      } catch (err) {
        if (active) {
          setError(getApiErrorMessage(err, "Unable to load transactions"));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadTransactions();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg mt-8"
    >
      <h2 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent mb-4">
        Recent Transactions
      </h2>

      {loading ? (
        <p className="text-gray-400 text-sm">Loading transactions...</p>
      ) : error ? (
        <p className="text-red-400 text-sm">{error}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-700 text-gray-300">
              <tr>
                <th className="py-3">Action</th>
                <th>Description</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan="3" className="text-center py-6 text-gray-400">
                    No Transactions Found
                  </td>
                </tr>
              ) : (
                transactions.map((tx, index) => (
                  <tr
                    key={tx._id || `${tx.action}-${index}`}
                    className="border-b border-zinc-800 hover:bg-zinc-800/60 transition"
                  >
                    <td className="py-4 font-semibold text-cyan-300">
                      {tx.action === "AI_BLOCKED" ? "Blocked by AI" : tx.action}
                    </td>
                    <td>{tx.description}</td>
                    <td className="text-gray-400">
                      {tx.createdAt
                        ? new Date(tx.createdAt).toLocaleString()
                        : "--"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
  );
}

export default TransactionTable;
