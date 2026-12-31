import { FaWallet } from "react-icons/fa";
import { useWallet } from "../../context/WalletContext";
import { shortenAddress } from "../../contracts/agentWalletAbi";

function WalletSettingsCard() {
  const { hasMetaMask, account, isOwner, isAgent, sessionUser } = useWallet();

  const statusText = !hasMetaMask
    ? "MetaMask Missing"
    : !account
    ? "Disconnected"
    : shortenAddress(account);

  const role = isOwner ? "Owner" : isAgent ? "Agent" : "Viewer";

  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 shadow-lg">
      <div className="flex justify-between items-center">
        <h3 className="text-gray-400">Connected Wallet</h3>
        <FaWallet className="text-green-400 text-xl" />
      </div>

      <p
        className={`text-lg font-bold font-mono mt-4 ${
          account ? "text-green-400" : "text-amber-300"
        }`}
        title={account || ""}
      >
        {statusText}
      </p>
      {account && (
        <p className="text-xs text-gray-400 mt-1">
          Role: {role} • API Auth: {sessionUser ? "Signed In" : "Signed Out"}
        </p>
      )}
    </div>
  );
}

export default WalletSettingsCard;
