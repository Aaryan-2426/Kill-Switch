import { FaShieldAlt } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";

function StatusCard() {
  const { contractData, contractLoading, contractError } = useWallet();
  const frozen = contractData?.frozen;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-gray-400">Status</h3>
        <FaShieldAlt
          className={`text-xl ${
            contractError
              ? "text-gray-500"
              : frozen
              ? "text-red-500"
              : "text-green-400"
          }`}
        />
      </div>

      <p
        className={`mt-3 font-semibold text-xl ${
          contractError
            ? "text-gray-400"
            : frozen
            ? "text-red-500"
            : "text-green-400"
        }`}
      >
        {contractLoading
          ? "Loading..."
          : contractError || !contractData
          ? "Unavailable"
          : frozen
          ? "Frozen"
          : "Protected"}
      </p>
    </motion.div>
  );
}

export default StatusCard;
