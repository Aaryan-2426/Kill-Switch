import { useState } from "react";
import { motion } from "framer-motion";
import { FaPowerOff } from "react-icons/fa";
import toast from "react-hot-toast";
import { useWallet } from "../../context/WalletContext";
import { formatWeb3Error } from "../../contracts/agentWalletAbi";

function EmergencyButton() {
  const {
    account,
    isOwner,
    wrongNetwork,
    contractData,
    executeOwnerAction,
    connectWallet,
    switchToTargetNetwork,
  } = useWallet();
  const [loading, setLoading] = useState(false);

  const runAction = async (label, fn) => {
    setLoading(true);
    try {
      await executeOwnerAction(label, fn);
    } catch (err) {
      toast.error(formatWeb3Error(err));
    } finally {
      setLoading(false);
    }
  };

  const disabled = loading || !account || !isOwner || wrongNetwork;

  return (
    <div className="flex flex-col items-center my-10">
      <motion.button
        whileHover={{ scale: disabled ? 1 : 1.06 }}
        whileTap={{ scale: disabled ? 1 : 0.96 }}
        onClick={() => runAction("Freeze Wallet", (c) => c.freeze())}
        disabled={disabled}
        className="w-52 h-52 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white flex flex-col items-center justify-center shadow-2xl cursor-pointer transition"
      >
        <FaPowerOff className="text-6xl mb-4" />
        <span className="text-xl font-bold">
          {loading ? "WAIT..." : "FREEZE"}
        </span>
        <span className="text-sm">WALLET (MetaMask)</span>
      </motion.button>

      <button
        onClick={() => runAction("Unfreeze Wallet", (c) => c.unfreeze())}
        disabled={disabled}
        className="mt-6 px-6 py-3 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold transition cursor-pointer"
      >
        UNFREEZE (MetaMask)
      </button>

      {!account && (
        <button
          onClick={connectWallet}
          className="mt-4 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-sm font-semibold cursor-pointer"
        >
          Connect Owner MetaMask Wallet
        </button>
      )}
      {account && wrongNetwork && (
        <button
          onClick={switchToTargetNetwork}
          className="mt-4 px-4 py-2 rounded-lg bg-yellow-500 hover:bg-yellow-400 text-black text-sm font-semibold cursor-pointer"
        >
          Switch to Target Network
        </button>
      )}
      {account && !wrongNetwork && !isOwner && contractData && (
        <p className="mt-4 text-sm text-amber-300">
          Only the contract owner ({contractData.owner}) can freeze or unfreeze.
        </p>
      )}

      <span className="text-xl font-bold tracking-[0.2em] text-red-400 mt-4">
        EMERGENCY KILL SWITCH
      </span>
    </div>
  );
}

export default EmergencyButton;
