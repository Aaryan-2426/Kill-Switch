import Navbar from "../components/Navbar/Navbar";
import Sidebar from "../components/Sidebar/Sidebar";
import { useWallet } from "../context/WalletContext";
import { shortenAddress } from "../contracts/agentWalletAbi";

function MainLayout({ children }) {
  const {
    wrongNetwork,
    targetNetworkName,
    switchToTargetNetwork,
    pendingLogTxs,
    retryPendingLog,
    dismissPendingLog,
    contractError,
    refreshContractData,
  } = useWallet();

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <Navbar />

      <div className="flex">
        <Sidebar />

        <main className="flex-1 ml-72 p-8">
          {wrongNetwork && (
            <div className="mb-6 p-4 rounded-xl border border-yellow-500/60 bg-yellow-500/10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-yellow-300">
                  Wrong MetaMask network
                </p>
                <p className="text-sm text-yellow-100/80">
                  Please switch your wallet to {targetNetworkName} to send owner
                  transactions.
                </p>
              </div>
              <button
                onClick={switchToTargetNetwork}
                className="px-4 py-2 rounded-lg bg-yellow-500 hover:bg-yellow-400 text-black font-semibold cursor-pointer"
              >
                Switch Network
              </button>
            </div>
          )}

          {contractError && (
            <div className="mb-6 p-4 rounded-xl border border-red-500/50 bg-red-500/10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-red-400">
                  On-chain status unavailable
                </p>
                <p className="text-sm text-red-200/80">{contractError}</p>
              </div>
              <button
                onClick={refreshContractData}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {pendingLogTxs.map((item) => (
            <div
              key={item.txHash}
              className="mb-4 p-4 rounded-xl border border-amber-500/60 bg-amber-500/10 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <p className="font-semibold text-amber-300">
                  {item.label} succeeded on-chain — backend logging failed
                </p>
                <p className="text-sm text-amber-100/80">
                  Tx {shortenAddress(item.txHash)}: {item.error}. Retry logging
                  below — this will NOT send a second blockchain transaction.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => retryPendingLog(item.txHash)}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold cursor-pointer"
                >
                  Retry Log (No Resend)
                </button>
                <button
                  onClick={() => dismissPendingLog(item.txHash)}
                  className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-gray-200 text-sm cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}

          {children}
        </main>
      </div>
    </div>
  );
}

export default MainLayout;
