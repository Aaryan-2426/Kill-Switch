import { FaLock } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";

function PolicyCard() {
  const { contractData, contractLoading, contractError } = useWallet();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-gray-400">Daily Limit</h3>
        <FaLock className="text-yellow-400 text-xl" />
      </div>

      <p className="text-yellow-400 mt-3 font-semibold text-xl">
        {contractLoading
          ? "Loading..."
          : contractError || !contractData
          ? "--"
          : `${Number(contractData.dailyLimit).toFixed(4)} ETH`}
      </p>
    </motion.div>
  );
}

export default PolicyCard;
