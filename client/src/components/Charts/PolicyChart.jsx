import { useEffect, useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { getDashboardStats } from "../../services/dashboardService";
import { getApiErrorMessage } from "../../services/api";
import { useWallet } from "../../context/WalletContext";
import { motion } from "framer-motion";

function PolicyChart() {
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
        if (active) {
          setData([
            { name: "Allowed", value: stats.allowed || 0 },
            { name: "Blocked", value: stats.blocked || 0 },
          ]);
        }
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, "Unable to load stats"));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadChart();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const COLORS = ["#22c55e", "#ef4444"];
  const hasValues = data.some((d) => d.value > 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
        <h2 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent mb-4">
          Allowed vs Blocked
        </h2>

        {loading ? (
          <p className="text-gray-400 text-sm py-12 text-center">Loading chart...</p>
        ) : error ? (
          <p className="text-red-400 text-sm py-12 text-center">{error}</p>
        ) : !hasValues ? (
          <p className="text-gray-400 text-sm py-12 text-center">
            No transfer evaluations recorded yet.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" outerRadius={100}>
                {data.map((entry, index) => (
                  <Cell key={entry.name} fill={COLORS[index]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
    </motion.div>
  );
}

export default PolicyChart;
