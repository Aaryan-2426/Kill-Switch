import { FaGlobe } from "react-icons/fa";
import { useWallet } from "../../context/WalletContext";
import { getNetworkName } from "../../contracts/agentWalletAbi";

function NetworkCard() {
  const { chainId, wrongNetwork, targetNetworkName } = useWallet();

  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 shadow-lg">
      <div className="flex justify-between items-center">
        <h3 className="text-gray-400">Network</h3>
        <FaGlobe className="text-cyan-400 text-xl" />
      </div>

      <p
        className={`text-lg font-bold mt-4 ${
          wrongNetwork ? "text-yellow-400" : "text-cyan-400"
        }`}
      >
        {chainId ? getNetworkName(chainId) : targetNetworkName}
      </p>
      <p className="text-xs text-gray-400 mt-1">
        Target: {targetNetworkName}
      </p>
    </div>
  );
}

export default NetworkCard;
