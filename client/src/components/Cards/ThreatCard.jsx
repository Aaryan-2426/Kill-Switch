import { FaRadiation } from "react-icons/fa";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useWallet } from "../../context/WalletContext";
import { getDashboardStats } from "../../services/dashboardService";

function ThreatCard() {
  const { contractData, refreshKey } = useWallet();
  const [latestRisk, setLatestRisk] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const stats = await getDashboardStats();
        const trend = stats.threatTrend || [];
        const latest = trend.length ? trend[trend.length - 1].risk : 0;
        if (active) setLatestRisk(latest);
      } catch {
        if (active) setLatestRisk(null);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const effectiveRisk = contractData?.frozen ? 100 : latestRisk;

  let level = "--";
  let color = "text-gray-400";
  if (effectiveRisk !== null) {
    if (effectiveRisk >= 80) {
      level = "HIGH";
      color = "text-red-400";
    } else if (effectiveRisk >= 40) {
      level = "MEDIUM";
      color = "text-yellow-400";
    } else {
      level = "LOW";
      color = "text-green-400";
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex justify-between">
        <h3 className="text-gray-400">Threat Level</h3>
        <FaRadiation className={`${color} text-xl`} />
      </div>

      <p className={`${color} mt-3 font-bold text-xl`}>{level}</p>
      {effectiveRisk !== null && (
        <p className="text-xs text-gray-400 mt-1">
          {contractData?.frozen
            ? "Wallet is frozen on-chain"
            : `Latest avg risk: ${effectiveRisk}/100`}
        </p>
      )}
    </motion.div>
  );
}

export default ThreatCard;
