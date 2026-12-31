import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { getDashboardStats } from "../../services/dashboardService";
import { getApiErrorMessage } from "../../services/api";
import { useWallet } from "../../context/WalletContext";
import { motion } from "framer-motion";

function TransactionChart() {
  const { refreshKey } = useWallet();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadChart() {
      setLoading(true);
      setError(null);
      try {
        const stats = await getDashboardStats();
        if (active) setData(stats.dailySpending || []);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, "Unable to load spending"));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadChart();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
    >
      <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
        <h2 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent mb-4">
          Daily Spending (ETH)
        </h2>

        {loading ? (
          <p className="text-gray-400 text-sm py-12 text-center">Loading chart...</p>
        ) : error ? (
          <p className="text-red-400 text-sm py-12 text-center">{error}</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data}>
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="amount" fill="#06b6d4" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </motion.div>
  );
}

export default TransactionChart;
