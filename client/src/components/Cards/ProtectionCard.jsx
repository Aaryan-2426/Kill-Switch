import { FaShieldAlt } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";

function ProtectionCard() {
  const { contractData, contractLoading, contractError } = useWallet();
  const enabled = contractData?.autoFreezeEnabled;

  return (
    <motion.div
      whileHover={{ scale: 1.03 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex justify-between items-center">
        <h3 className="text-gray-400">Auto-Freeze</h3>
        <FaShieldAlt className="text-yellow-400 text-xl" />
      </div>

      <p
        className={`text-2xl font-bold mt-4 ${
          enabled ? "text-green-400" : "text-yellow-400"
        }`}
      >
        {contractLoading
          ? "..."
          : contractError || !contractData
          ? "--"
          : enabled
          ? "Enabled"
          : "Disabled"}
      </p>
    </motion.div>
  );
}

export default ProtectionCard;
