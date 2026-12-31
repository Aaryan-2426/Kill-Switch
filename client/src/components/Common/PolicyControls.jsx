import { useState } from "react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import { FaEdit, FaWallet, FaShieldAlt, FaPowerOff } from "react-icons/fa";
import { useWallet } from "../../context/WalletContext";
import { formatWeb3Error } from "../../contracts/agentWalletAbi";

function PolicyControls({ openLimitModal, openWalletsModal }) {
  const {
    account,
    isOwner,
    wrongNetwork,
    contractData,
    executeOwnerAction,
  } = useWallet();
  const [busy, setBusy] = useState(false);

  const disabled = busy || !account || !isOwner || wrongNetwork;
  const autoFreezeEnabled = contractData?.autoFreezeEnabled ?? true;

  const runAction = async (label, fn) => {
    setBusy(true);
    try {
      await executeOwnerAction(label, fn);
    } catch (err) {
      toast.error(formatWeb3Error(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 mt-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
        <h2 className="text-2xl font-bold">Owner Policy Controls (MetaMask)</h2>
        {!account ? (
          <span className="text-xs text-amber-300">Connect MetaMask owner wallet</span>
        ) : wrongNetwork ? (
          <span className="text-xs text-yellow-300">Switch to target network</span>
        ) : !isOwner ? (
          <span className="text-xs text-amber-300">Connected wallet is not contract owner</span>
        ) : (
          <span className="text-xs text-green-400">Owner wallet ready</span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={openLimitModal}
          disabled={disabled}
          className="flex items-center justify-center gap-3 bg-cyan-500 hover:bg-cyan-600 disabled:opacity-40 disabled:cursor-not-allowed text-black font-semibold py-3 rounded-lg transition cursor-pointer"
        >
          <FaEdit />
          Edit Daily Limit
        </button>

        <button
          onClick={openWalletsModal}
          disabled={disabled}
          className="flex items-center justify-center gap-3 bg-green-500 hover:bg-green-600 disabled:opacity-40 disabled:cursor-not-allowed text-black font-semibold py-3 rounded-lg transition cursor-pointer"
        >
          <FaWallet />
          Manage Allowed Wallets
        </button>

        <button
          onClick={() =>
            runAction(
              autoFreezeEnabled ? "Disable Auto-Freeze" : "Enable Auto-Freeze",
              (c) => c.setAutoFreeze(!autoFreezeEnabled)
            )
          }
          disabled={disabled}
          className="flex items-center justify-center gap-3 bg-yellow-500 hover:bg-yellow-600 disabled:opacity-40 disabled:cursor-not-allowed text-black font-semibold py-3 rounded-lg transition cursor-pointer"
        >
          <FaShieldAlt />
          {autoFreezeEnabled
            ? "Disable On-Chain Auto-Freeze"
            : "Enable On-Chain Auto-Freeze"}
        </button>

        <button
          onClick={() => runAction("Freeze Wallet", (c) => c.freeze())}
          disabled={disabled}
          className="flex items-center justify-center gap-3 bg-red-500 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition cursor-pointer"
        >
          <FaPowerOff />
          Emergency Freeze
        </button>

        <button
          onClick={() => runAction("Unfreeze Wallet", (c) => c.unfreeze())}
          disabled={disabled}
          className="flex items-center justify-center gap-3 bg-green-600 hover:bg-green-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition md:col-span-2 cursor-pointer"
        >
          <FaPowerOff />
          Unfreeze Wallet
        </button>
      </div>
    </motion.div>
  );
}

export default PolicyControls;
