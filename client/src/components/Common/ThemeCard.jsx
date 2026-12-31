import { FaFileContract } from "react-icons/fa";
import { useWallet } from "../../context/WalletContext";
import { shortenAddress } from "../../contracts/agentWalletAbi";

function ThemeCard() {
  const { contractAddress, contractData } = useWallet();

  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 shadow-lg">
      <div className="flex justify-between items-center">
        <h3 className="text-gray-400">Contract & Agent</h3>
        <FaFileContract className="text-yellow-400 text-xl" />
      </div>

      <p
        className="text-yellow-400 text-sm font-mono font-bold mt-4"
        title={contractAddress || ""}
      >
        Contract: {contractAddress ? shortenAddress(contractAddress) : "Not set"}
      </p>
      <p
        className="text-xs text-gray-300 font-mono mt-1"
        title={contractData?.aiAgent || ""}
      >
        Agent:{" "}
        {contractData?.aiAgent
          ? shortenAddress(contractData.aiAgent)
          : "Not configured"}
      </p>
    </div>
  );
}

export default ThemeCard;
