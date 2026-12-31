import { FaServer } from "react-icons/fa";
import { useEffect, useState } from "react";
import { getHealth } from "../../services/walletService";
import { useWallet } from "../../context/WalletContext";

function NotificationCard() {
  const { refreshKey } = useWallet();
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await getHealth();
        if (active) {
          setHealth(data);
          setError(false);
        }
      } catch {
        if (active) setError(true);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 shadow-lg">
      <div className="flex justify-between items-center">
        <h3 className="text-gray-400">Backend Health</h3>
        <FaServer className="text-cyan-400 text-xl" />
      </div>

      {error ? (
        <p className="text-red-400 text-lg font-bold mt-4">Offline</p>
      ) : !health ? (
        <p className="text-gray-400 text-sm mt-4">Checking...</p>
      ) : (
        <div className="mt-4 space-y-1 text-xs">
          <p className={health.dbConnected ? "text-green-400" : "text-red-400"}>
            MongoDB: {health.dbConnected ? "Connected" : "Disconnected"}
          </p>
          <p
            className={
              health.blockchainConfigured ? "text-green-400" : "text-red-400"
            }
          >
            RPC: {health.blockchainConfigured ? "Configured" : "Missing"}
          </p>
          <p
            className={
              health.hasAgentSigner ? "text-green-400" : "text-amber-300"
            }
          >
            Agent Signer: {health.hasAgentSigner ? "Ready" : "Read-only"}
          </p>
        </div>
      )}
    </div>
  );
}

export default NotificationCard;
