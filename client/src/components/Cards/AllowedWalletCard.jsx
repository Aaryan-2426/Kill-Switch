import { FaUsers } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";

function AllowedWalletCard() {
  const { contractData, contractLoading, contractError } = useWallet();
  const count = contractData?.allowedWallets?.length;

  return (
    <motion.div
      whileHover={{ scale: 1.03 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex justify-between items-center">
        <h3 className="text-gray-400">Allowed Wallets</h3>
        <FaUsers className="text-green-400 text-xl" />
      </div>

      <p className="text-green-400 text-2xl font-bold mt-4">
        {contractLoading ? "..." : contractError ? "--" : count ?? 0}
      </p>
    </motion.div>
  );
}

export default AllowedWalletCard;
