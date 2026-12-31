import { FaUserShield } from "react-icons/fa";
import { motion } from "framer-motion";
import { useWallet } from "../../context/WalletContext";
import { shortenAddress } from "../../contracts/agentWalletAbi";

function AllowedWallets() {
  const { contractData, contractLoading, contractError } = useWallet();
  const wallets = contractData?.allowedWallets || [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:border-cyan-500 transition-all duration-300"
    >
      <div className="flex justify-between">
        <h3 className="text-gray-400">Allowed Wallets</h3>
        <FaUserShield className="text-cyan-400 text-xl" />
      </div>

      <div className="mt-4 space-y-1.5 text-sm">
        {contractLoading ? (
          <p className="text-gray-500">Loading...</p>
        ) : contractError ? (
          <p className="text-red-400">Unavailable</p>
        ) : wallets.length === 0 ? (
          <p className="text-gray-400">None configured</p>
        ) : (
          wallets.slice(0, 4).map((addr) => (
            <p key={addr} className="font-mono text-cyan-300" title={addr}>
              {shortenAddress(addr)}
            </p>
          ))
        )}
        {wallets.length > 4 && (
          <p className="text-xs text-gray-400">+{wallets.length - 4} more</p>
        )}
      </div>
    </motion.div>
  );
}

export default AllowedWallets;
