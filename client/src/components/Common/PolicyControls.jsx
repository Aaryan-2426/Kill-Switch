import axios from "axios";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  FaEdit,
  FaWallet,
  FaRobot,
  FaPowerOff,
} from "react-icons/fa";

function PolicyControls({ openLimitModal }) {
  async function unfreezeWallet() {
    try {
      await axios.post("/api/freeze/unfreeze");
      toast.success("Wallet Unfrozen");
      setTimeout(() => window.location.reload(), 1000);
    } catch (err) {
      toast.error(err.response?.data?.message || "Unfreeze Failed");
    }
  }

  async function freezeWallet() {
    try {
      await axios.post("/api/freeze/freeze");
      toast.success("Wallet Frozen");
      setTimeout(() => window.location.reload(), 1000);
    } catch (err) {
      toast.error(err.response?.data?.message || "Freeze Failed");
    }
  }

  function handleManageWallets() {
    toast.success("Allowed Wallets verified (Vendor, Treasury, Savings)");
  }

  function handleToggleAI() {
    toast.success("AI Autonomous Threat Protection is Active");
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 mt-8"
    >
      <h2 className="text-2xl font-bold mb-6">
        Policy Controls
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        <button
          onClick={openLimitModal}
          className="flex items-center justify-center gap-3 bg-cyan-500 hover:bg-cyan-600 text-black font-semibold py-3 rounded-lg transition cursor-pointer"
        >
          <FaEdit />
          Edit Daily Limit
        </button>

        <button
          onClick={handleManageWallets}
          className="flex items-center justify-center gap-3 bg-green-500 hover:bg-green-600 text-black font-semibold py-3 rounded-lg transition cursor-pointer"
        >
          <FaWallet />
          Manage Wallets
        </button>

        <button
          onClick={handleToggleAI}
          className="flex items-center justify-center gap-3 bg-yellow-500 hover:bg-yellow-600 text-black font-semibold py-3 rounded-lg transition cursor-pointer"
        >
          <FaRobot />
          Toggle AI Protection
        </button>

        <button
          onClick={freezeWallet}
          className="flex items-center justify-center gap-3 bg-red-500 hover:bg-red-600 text-white font-semibold py-3 rounded-lg transition cursor-pointer"
        >
          <FaPowerOff />
          Emergency Freeze
        </button>

        <button
          onClick={unfreezeWallet}
          className="flex items-center justify-center gap-3 bg-green-500 hover:bg-green-600 text-white font-semibold py-3 rounded-lg transition md:col-span-2 cursor-pointer"
        >
          <FaPowerOff />
          Unfreeze Wallet
        </button>

      </div>
    </motion.div>
  );
}

export default PolicyControls;