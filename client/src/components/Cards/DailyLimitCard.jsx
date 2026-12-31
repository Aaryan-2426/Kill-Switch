import { FaChartLine } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";

function DailyLimitCard() {
  const { contractData, contractLoading, contractError } = useWallet();

  return (
    <motion.div
      whileHover={{ scale: 1.03 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex justify-between items-center">
        <h3 className="text-gray-300 font-semibold">Daily Limit</h3>
        <FaChartLine className="text-cyan-400 text-xl" />
      </div>

      <p className="text-cyan-400 text-2xl font-bold mt-4">
        {contractLoading
          ? "..."
          : contractError || !contractData
          ? "--"
          : `${Number(contractData.dailyLimit).toFixed(4)} ETH`}
      </p>
    </motion.div>
  );
}

export default DailyLimitCard;
