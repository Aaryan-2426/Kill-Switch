import { FaEthereum } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";

function BalanceCard() {
  const { contractData, contractLoading, contractError } = useWallet();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-gray-400">Contract Balance</h3>
        <FaEthereum className="text-cyan-400 text-xl" />
      </div>

      <p className="text-cyan-400 mt-3 font-semibold text-xl">
        {contractLoading
          ? "Loading..."
          : contractError || !contractData
          ? "--"
          : `${Number(contractData.balance).toFixed(4)} ETH`}
      </p>
    </motion.div>
  );
}

export default BalanceCard;
