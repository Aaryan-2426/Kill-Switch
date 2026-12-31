import { useState } from "react";
import { parseEther } from "ethers";
import toast from "react-hot-toast";
import { useWallet } from "../../context/WalletContext";
import { formatWeb3Error } from "../../contracts/agentWalletAbi";

function LimitModal({ open, onClose }) {
  const { executeOwnerAction } = useWallet();
  const [limit, setLimit] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!open) return null;

  async function handleUpdate() {
    setError(null);
    const trimmed = String(limit).trim();
    if (!/^\d+(\.\d{1,18})?$/.test(trimmed)) {
      setError("Enter a valid positive ETH amount (supports decimals like 0.5).");
      return;
    }

    let limitWei;
    try {
      limitWei = parseEther(trimmed);
      if (limitWei <= 0n) {
        setError("Daily limit must be greater than zero.");
        return;
      }
    } catch {
      setError("Could not parse ETH amount.");
      return;
    }

    setSubmitting(true);
    try {
      await executeOwnerAction(`Update Daily Limit (${trimmed} ETH)`, (c) =>
        c.changeLimit(limitWei)
      );
      setLimit("");
      onClose();
    } catch (err) {
      const msg = formatWeb3Error(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex justify-center items-center z-50">
      <div className="bg-zinc-900 p-8 rounded-xl w-96 border border-cyan-500">
        <h2 className="text-2xl font-bold mb-2">Update Daily Limit</h2>
        <p className="text-xs text-gray-400 mb-5">
          Signed directly by your MetaMask owner wallet (stored in wei on-chain).
        </p>

        <input
          type="number"
          step="any"
          min="0"
          placeholder="e.g. 0.5 or 10"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
          className="w-full p-3 rounded-lg bg-zinc-800 border border-zinc-700"
        />

        {error && <p className="text-red-400 text-xs mt-3">{error}</p>}

        <div className="flex justify-end gap-4 mt-6">
          <button
            onClick={onClose}
            disabled={submitting}
            className="px-5 py-2 rounded bg-gray-700 hover:bg-gray-600 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleUpdate}
            disabled={submitting}
            className="px-5 py-2 rounded bg-cyan-500 hover:bg-cyan-400 text-black font-semibold disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Signing..." : "Update"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default LimitModal;
