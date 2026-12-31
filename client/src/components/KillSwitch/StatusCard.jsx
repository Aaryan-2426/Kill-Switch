import { FaShieldAlt } from "react-icons/fa";
import { useWallet } from "../../context/WalletContext";

function StatusCard() {
  const { contractData, contractLoading, contractError } = useWallet();
  const frozen = contractData?.frozen;

  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 shadow-lg">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Wallet Status</h2>
        <FaShieldAlt
          className={`text-2xl ${
            contractError
              ? "text-gray-500"
              : frozen
              ? "text-red-400"
              : "text-green-400"
          }`}
        />
      </div>

      <div className="mt-6">
        {contractLoading ? (
          <span className="text-gray-400 text-sm">Loading on-chain status...</span>
        ) : contractError ? (
          <span className="text-red-400 text-sm">Unavailable</span>
        ) : (
          <span
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-semibold ${
              frozen
                ? "bg-red-500/20 text-red-400"
                : "bg-green-500/20 text-green-400"
            }`}
          >
            {frozen ? "Frozen On-Chain" : "Active / Protected"}
          </span>
        )}
      </div>
    </div>
  );
}

export default StatusCard;
