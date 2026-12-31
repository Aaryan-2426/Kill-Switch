import { useState } from "react";
import toast from "react-hot-toast";
import { analyzePrompt } from "../../services/agentService";
import { getApiErrorMessage } from "../../services/api";
import { useWallet } from "../../context/WalletContext";
import { shortenAddress } from "../../contracts/agentWalletAbi";

function generateRequestId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `ui-${crypto.randomUUID()}`;
  }
  return `ui-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function PromptBox({ setResult }) {
  const {
    account,
    sessionToken,
    isOwner,
    isAgent,
    contractData,
    connectWallet,
    signIn,
    bumpRefresh,
  } = useWallet();

  const [selectedReceiver, setSelectedReceiver] = useState("");
  const [customReceiver, setCustomReceiver] = useState("");
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const allowedWallets = contractData?.allowedWallets || [];
  const receiver =
    selectedReceiver === "__custom__"
      ? customReceiver.trim()
      : selectedReceiver;

  const submit = async () => {
    setError(null);
    if (!receiver || !amount || !purpose.trim()) {
      const msg = "Please fill in receiver address, amount, and purpose.";
      setError(msg);
      toast.error(msg);
      return;
    }

    let token = sessionToken;
    if (!token) {
      token = await signIn();
      if (!token) return;
    }

    setSubmitting(true);
    try {
      const data = await analyzePrompt(
        {
          receiver,
          amount: String(amount).trim(),
          purpose: purpose.trim(),
        },
        {
          token,
          idempotencyKey: generateRequestId(),
        }
      );

      setResult(data);
      bumpRefresh();

      if (data.outcome === "ALLOWED") {
        toast.success("Transfer approved by rules + AI and executed on-chain");
      } else if (data.autoFrozen) {
        toast.error(`Auto-frozen on-chain: ${data.message || data.label}`);
      } else if (data.blockedBy === "AI") {
        toast.error(`Blocked by AI: ${data.evaluation?.reason || data.message}`);
      } else {
        toast.error(data.message || "Transfer blocked");
      }
    } catch (err) {
      const msg = getApiErrorMessage(err, "Transfer request failed");
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const canAuthenticate = isOwner || isAgent;

  return (
    <div className="bg-zinc-900 rounded-2xl border border-cyan-500/20 shadow-xl p-8">
      {!account ? (
        <div className="mb-6 p-4 rounded-xl bg-zinc-950 border border-zinc-700 flex items-center justify-between gap-4">
          <p className="text-sm text-gray-300">
            Connect MetaMask and sign in as the contract owner or agent to
            submit transfers.
          </p>
          <button
            onClick={connectWallet}
            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 font-semibold text-sm cursor-pointer"
          >
            Connect MetaMask
          </button>
        </div>
      ) : !canAuthenticate ? (
        <div className="mb-6 p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-sm text-amber-200">
          Connected account ({shortenAddress(account)}) is neither the contract
          owner nor the configured agent. Transfers require an authorized
          MetaMask login.
        </div>
      ) : !sessionToken ? (
        <div className="mb-6 p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/40 flex items-center justify-between gap-4">
          <p className="text-sm text-indigo-200">
            Sign in with MetaMask to authenticate your transfer request (no
            secret key is stored in the browser).
          </p>
          <button
            onClick={signIn}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-semibold text-sm cursor-pointer"
          >
            Sign In
          </button>
        </div>
      ) : null}

      <div className="mb-4">
        <label className="text-gray-300 text-sm">Receiver Wallet</label>
        <select
          value={selectedReceiver}
          onChange={(e) => setSelectedReceiver(e.target.value)}
          className="w-full mt-2 p-3 rounded-xl bg-zinc-950 border border-zinc-700 focus:border-cyan-400 outline-none"
        >
          <option value="">Select allowed wallet or custom address...</option>
          {allowedWallets.map((addr) => (
            <option key={addr} value={addr}>
              {addr} (On-chain allowlisted)
            </option>
          ))}
          <option value="__custom__">Enter custom 0x address (e.g. test blocked/auto-freeze)</option>
        </select>

        {selectedReceiver === "__custom__" && (
          <input
            type="text"
            value={customReceiver}
            onChange={(e) => setCustomReceiver(e.target.value)}
            placeholder="0x..."
            className="w-full mt-3 p-3 rounded-lg bg-zinc-950 border border-zinc-700 font-mono text-sm"
          />
        )}
      </div>

      <div className="mb-4">
        <label className="text-gray-300 text-sm">Amount (ETH)</label>
        <input
          type="number"
          step="any"
          min="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.25"
          className="w-full mt-2 p-3 rounded-lg bg-zinc-950 border border-zinc-700"
        />
        {contractData && (
          <p className="text-xs text-gray-400 mt-1">
            Remaining daily limit: {Number(contractData.remainingLimit).toFixed(4)} ETH •
            Contract balance: {Number(contractData.balance).toFixed(4)} ETH
          </p>
        )}
      </div>

      <div className="mb-4">
        <label className="text-gray-300 text-sm">
          Purpose (treated as untrusted data by Gemini)
        </label>
        <input
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="Monthly cloud hosting invoice"
          maxLength={500}
          className="w-full mt-2 p-3 rounded-lg bg-zinc-950 border border-zinc-700"
        />
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 text-sm">
          {error}
        </div>
      )}

      <button
        onClick={submit}
        disabled={submitting || (account && !canAuthenticate)}
        className="w-full mt-2 py-4 rounded-xl font-bold text-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 shadow-lg transition cursor-pointer"
      >
        {submitting ? "Evaluating & Submitting..." : "Execute Policy-Checked Transfer"}
      </button>
    </div>
  );
}

export default PromptBox;
