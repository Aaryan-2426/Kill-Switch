import { FaWallet } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";
import { shortenAddress } from "../../contracts/agentWalletAbi";

function WalletCard() {
  const { contractData, contractLoading, contractError } = useWallet();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-gray-400">Contract Owner</h3>
        <FaWallet className="text-cyan-400 text-xl" />
      </div>

      <div
        className="text-cyan-400 mt-3 font-semibold font-mono"
        title={contractData?.owner || ""}
      >
        {contractLoading
          ? "Loading..."
          : contractError || !contractData
          ? "--"
          : shortenAddress(contractData.owner)}
      </div>
    </motion.div>
  );
}

export default WalletCard;
