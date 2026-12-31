import { FaCoins } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";

function RemainingCard() {
  const { contractData, contractLoading, contractError } = useWallet();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-gray-400">Remaining Today</h3>
        <FaCoins className="text-green-400 text-xl" />
      </div>

      <p className="text-green-400 mt-3 font-bold text-xl">
        {contractLoading
          ? "Loading..."
          : contractError || !contractData
          ? "--"
          : `${Number(contractData.remainingLimit).toFixed(4)} ETH`}
      </p>
      {contractData && (
        <p className="text-xs text-gray-400 mt-1">
          Spent today: {Number(contractData.spentToday).toFixed(4)} ETH
        </p>
      )}
    </motion.div>
  );
}

export default RemainingCard;
