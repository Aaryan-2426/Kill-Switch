import { useWallet } from "../../context/WalletContext";
import { getNetworkName, shortenAddress } from "../../contracts/agentWalletAbi";

function Navbar() {
  const {
    hasMetaMask,
    account,
    signerBalance,
    chainId,
    wrongNetwork,
    connecting,
    isOwner,
    isAgent,
    sessionUser,
    authenticating,
    connectWallet,
    switchToTargetNetwork,
    signIn,
    signOut,
  } = useWallet();

  const roleLabel = isOwner ? "Owner" : isAgent ? "Agent" : "Viewer";

  return (
    <header className="sticky top-0 z-50 h-20 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between px-8">
      <div>
        <h1 className="text-3xl font-extrabold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
          Kill Switch AI
        </h1>
        <p className="text-sm text-gray-300 tracking-wide">
          On-Chain Rules + Gemini Policy Review
        </p>
      </div>

      <div className="flex items-center gap-3">
        {account && (
          <button
            onClick={wrongNetwork ? switchToTargetNetwork : undefined}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
              wrongNetwork
                ? "border-yellow-500 text-yellow-300 bg-yellow-500/10 cursor-pointer"
                : "border-zinc-700 text-gray-300 bg-zinc-900"
            }`}
          >
            {wrongNetwork ? "Wrong Network (Switch)" : getNetworkName(chainId)}
          </button>
        )}

        {account && !sessionUser && (isOwner || isAgent) && (
          <button
            onClick={signIn}
            disabled={authenticating}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
          >
            {authenticating ? "Signing..." : "Sign In"}
          </button>
        )}

        {sessionUser && (
          <button
            onClick={signOut}
            className="px-3 py-1.5 rounded-full text-xs font-semibold border border-green-500/50 bg-green-500/10 text-green-300 hover:bg-green-500/20 cursor-pointer"
            title={`Signed in as ${sessionUser.role}. Click to sign out.`}
          >
            Auth: {sessionUser.role} (Sign Out)
          </button>
        )}

        {!account ? (
          <button
            onClick={connectWallet}
            disabled={connecting}
            className="bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 px-5 py-2 rounded-xl font-semibold text-white shadow-lg transition cursor-pointer"
          >
            {!hasMetaMask
              ? "Install MetaMask"
              : connecting
              ? "Connecting..."
              : "Connect MetaMask"}
          </button>
        ) : (
          <div className="bg-zinc-800 border border-cyan-500/20 rounded-full px-4 py-2 flex items-center gap-3 shadow-lg text-sm">
            <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-700 text-cyan-300 font-semibold">
              {roleLabel}
            </span>
            <span className="text-cyan-400 font-semibold font-mono">
              {shortenAddress(account)}
            </span>
            <span className="text-green-400 font-semibold">
              {signerBalance !== null ? `${Number(signerBalance).toFixed(3)} ETH` : "..."}
            </span>
          </div>
        )}
      </div>
    </header>
  );
}

export default Navbar;
