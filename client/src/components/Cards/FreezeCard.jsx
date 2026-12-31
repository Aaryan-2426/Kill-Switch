import { FaLock } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";

function FreezeCard() {
  const { contractData, contractLoading, contractError } = useWallet();
  const frozen = contractData?.frozen;

  return (
    <motion.div
      whileHover={{ scale: 1.03 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex justify-between items-center">
        <h3 className="text-gray-400">Emergency Freeze</h3>
        <FaLock className="text-red-400 text-xl" />
      </div>

      <p
        className={`text-2xl font-bold mt-4 ${
          contractError
            ? "text-gray-400"
            : frozen
            ? "text-red-400"
            : "text-green-400"
        }`}
      >
        {contractLoading
          ? "..."
          : contractError || !contractData
          ? "--"
          : frozen
          ? "Frozen"
          : "Active"}
      </p>
    </motion.div>
  );
}

export default FreezeCard;
