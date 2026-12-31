import { useState } from "react";
import { isAddress } from "ethers";
import toast from "react-hot-toast";
import { useWallet } from "../../context/WalletContext";
import { formatWeb3Error } from "../../contracts/agentWalletAbi";

function AllowedWalletsModal({ open, onClose }) {
  const { contractData, executeOwnerAction } = useWallet();
  const [newAddress, setNewAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (!open) return null;

  const wallets = contractData?.allowedWallets || [];

  async function handleAdd() {
    setError(null);
    const trimmed = newAddress.trim();
    if (!isAddress(trimmed)) {
      setError("Enter a valid Ethereum address (0x...).");
      return;
    }
    setBusy(true);
    try {
      await executeOwnerAction("Add Allowed Wallet", (c) =>
        c.addAllowed(trimmed)
      );
      setNewAddress("");
    } catch (err) {
      const msg = formatWeb3Error(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(addr) {
    setError(null);
    setBusy(true);
    try {
      await executeOwnerAction("Remove Allowed Wallet", (c) =>
        c.removeAllowed(addr)
      );
    } catch (err) {
      const msg = formatWeb3Error(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex justify-center items-center z-50">
      <div className="bg-zinc-900 p-8 rounded-xl w-full max-w-lg border border-green-500/60">
        <h2 className="text-2xl font-bold mb-2">Manage Allowed Wallets</h2>
        <p className="text-xs text-gray-400 mb-5">
          All updates are signed directly by your MetaMask owner wallet.
        </p>

        <div className="flex gap-2 mb-4">
          <input
            type="text"
            placeholder="0x..."
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            className="flex-1 p-3 rounded-lg bg-zinc-800 border border-zinc-700 font-mono text-sm"
          />
          <button
            onClick={handleAdd}
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-green-600 hover:bg-green-500 text-white font-semibold disabled:opacity-50 cursor-pointer"
          >
            Add
          </button>
        </div>

        {error && <p className="text-red-400 text-xs mb-3">{error}</p>}

        <div className="max-h-60 overflow-y-auto space-y-2 border-t border-zinc-800 pt-4">
          {wallets.length === 0 ? (
            <p className="text-gray-400 text-sm">No allowlisted wallets on-chain.</p>
          ) : (
            wallets.map((addr) => (
              <div
                key={addr}
                className="flex items-center justify-between gap-3 bg-zinc-950 p-3 rounded-lg border border-zinc-800"
              >
                <span className="font-mono text-xs text-cyan-300 break-all">
                  {addr}
                </span>
                <button
                  onClick={() => handleRemove(addr)}
                  disabled={busy}
                  className="px-3 py-1 rounded bg-red-600 hover:bg-red-500 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end mt-6">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded bg-gray-700 hover:bg-gray-600 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default AllowedWalletsModal;
