import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { BrowserProvider, Contract, formatEther } from "ethers";
import toast from "react-hot-toast";
import {
  AGENT_WALLET_ABI,
  CONTRACT_ADDRESS,
  TARGET_CHAIN_ID,
  TARGET_NETWORK_NAME,
  formatWeb3Error,
  getChainHex,
  isUserRejectedError,
} from "../contracts/agentWalletAbi";
import {
  requestChallenge,
  verifySignature,
  logoutSession,
} from "../services/authService";
import { getWallet } from "../services/walletService";
import { logVerifiedTransaction } from "../services/transactionService";
import { getApiErrorMessage } from "../services/api";

const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const [hasMetaMask, setHasMetaMask] = useState(
    () => typeof window !== "undefined" && Boolean(window.ethereum)
  );
  const [account, setAccount] = useState(null);
  const [signerBalance, setSignerBalance] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [walletError, setWalletError] = useState(null);

  // MetaMask wallet-signature session (NEVER stores API_AUTH_TOKEN in browser)
  const [sessionToken, setSessionToken] = useState(null);
  const [sessionUser, setSessionUser] = useState(null);
  const [authenticating, setAuthenticating] = useState(false);

  // Real on-chain snapshot from backend GET /api/wallet
  const [contractData, setContractData] = useState(null);
  const [contractLoading, setContractLoading] = useState(true);
  const [contractError, setContractError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Owner transactions that succeeded on-chain but failed backend logging
  const [pendingLogTxs, setPendingLogTxs] = useState([]);

  const activeContractAddress =
    CONTRACT_ADDRESS || contractData?.contractAddress || "";

  const wrongNetwork = Boolean(
    account && chainId && Number(chainId) !== Number(TARGET_CHAIN_ID)
  );

  const isOwner = Boolean(
    account &&
      contractData?.owner &&
      account.toLowerCase() === contractData.owner.toLowerCase()
  );

  const isAgent = Boolean(
    account &&
      contractData?.aiAgent &&
      account.toLowerCase() === contractData.aiAgent.toLowerCase()
  );

  const clearSession = useCallback(() => {
    setSessionToken(null);
    setSessionUser(null);
  }, []);

  const refreshContractData = useCallback(async () => {
    setContractLoading(true);
    setContractError(null);
    try {
      const data = await getWallet();
      setContractData(data);
    } catch (err) {
      setContractData(null);
      setContractError(
        getApiErrorMessage(err, "Unable to read AgentWallet state from backend")
      );
    } finally {
      setContractLoading(false);
    }
  }, []);

  const bumpRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    getWallet()
      .then((data) => {
        if (active) {
          setContractData(data);
          setContractError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setContractData(null);
          setContractError(
            getApiErrorMessage(err, "Unable to read AgentWallet state from backend")
          );
        }
      })
      .finally(() => {
        if (active) setContractLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const loadAccountState = useCallback(async (selectedAddress = null) => {
    if (!window.ethereum) {
      setHasMetaMask(false);
      return null;
    }
    setHasMetaMask(true);
    const provider = new BrowserProvider(window.ethereum);
    const net = await provider.getNetwork();
    setChainId(Number(net.chainId));

    const accounts = selectedAddress
      ? [selectedAddress]
      : await window.ethereum.request({ method: "eth_accounts" });

    if (!accounts || accounts.length === 0) {
      setAccount(null);
      setSignerBalance(null);
      return null;
    }

    const addr = accounts[0];
    setAccount(addr);
    const bal = await provider.getBalance(addr);
    setSignerBalance(formatEther(bal));
    return addr;
  }, []);

  // Hydrate existing MetaMask connection & attach account/network listeners
  useEffect(() => {
    if (!window.ethereum) return;

    let active = true;
    (async () => {
      try {
        const provider = new BrowserProvider(window.ethereum);
        const net = await provider.getNetwork();
        const accounts = await window.ethereum.request({
          method: "eth_accounts",
        });
        if (!active) return;
        setChainId(Number(net.chainId));
        if (accounts && accounts.length > 0) {
          const addr = accounts[0];
          setAccount(addr);
          const bal = await provider.getBalance(addr);
          if (active) setSignerBalance(formatEther(bal));
        }
      } catch (err) {
        if (active) setWalletError(formatWeb3Error(err));
      }
    })();

    const handleAccountsChanged = (accounts) => {
      // Security requirement: always clear backend login session on account change
      clearSession();
      setWalletError(null);

      if (!accounts || accounts.length === 0) {
        setAccount(null);
        setSignerBalance(null);
        toast("MetaMask account disconnected");
        return;
      }

      loadAccountState(accounts[0])
        .then(() => {
          toast("Account changed — please sign in again");
        })
        .catch((err) => setWalletError(formatWeb3Error(err)));
    };

    const handleChainChanged = (hexChainId) => {
      const nextChainId = parseInt(hexChainId, 16);
      setChainId(nextChainId);
      setWalletError(null);
      loadAccountState().catch(() => {});
      bumpRefresh();

      if (nextChainId !== Number(TARGET_CHAIN_ID)) {
        toast.error(
          `Wrong network detected. Please switch to ${TARGET_NETWORK_NAME}.`
        );
      } else {
        toast.success(`Switched to ${TARGET_NETWORK_NAME}`);
      }
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      active = false;
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, [loadAccountState, clearSession, bumpRefresh]);

  const connectWallet = useCallback(async () => {
    if (!window.ethereum) {
      const msg = "MetaMask is not installed. Install MetaMask to continue.";
      setWalletError(msg);
      toast.error(msg);
      return null;
    }

    setConnecting(true);
    setWalletError(null);
    try {
      const accounts = await window.ethereum.request({
        method: "eth_requestAccounts",
      });
      const addr = await loadAccountState(accounts[0]);
      toast.success("MetaMask connected");
      return addr;
    } catch (err) {
      const msg = formatWeb3Error(err);
      setWalletError(msg);
      toast.error(msg);
      return null;
    } finally {
      setConnecting(false);
    }
  }, [loadAccountState]);

  const switchToTargetNetwork = useCallback(async () => {
    if (!window.ethereum) return false;
    const hexId = getChainHex(TARGET_CHAIN_ID);
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexId }],
      });
      return true;
    } catch (err) {
      if (err?.code === 4902 && Number(TARGET_CHAIN_ID) === 31337) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: hexId,
                chainName: "Hardhat Local",
                rpcUrls: ["http://127.0.0.1:8545"],
                nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
              },
            ],
          });
          return true;
        } catch (addErr) {
          toast.error(formatWeb3Error(addErr));
          return false;
        }
      }
      toast.error(formatWeb3Error(err));
      return false;
    }
  }, []);

  const signIn = useCallback(async () => {
    if (!window.ethereum) {
      toast.error("Install MetaMask to sign in");
      return null;
    }

    setAuthenticating(true);
    setWalletError(null);
    try {
      const activeAccount = account || (await connectWallet());
      if (!activeAccount) return null;

      const challenge = await requestChallenge(activeAccount);
      const provider = new BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const signature = await signer.signMessage(challenge.message);

      const verified = await verifySignature({
        address: activeAccount,
        nonce: challenge.nonce,
        signature,
      });

      setSessionToken(verified.token);
      setSessionUser(verified.user);
      toast.success(`Signed in as ${verified.user.role}`);
      return verified.token;
    } catch (err) {
      const msg = isUserRejectedError(err)
        ? "Signature request rejected in MetaMask."
        : getApiErrorMessage(err, formatWeb3Error(err));
      setWalletError(msg);
      toast.error(msg);
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, [account, connectWallet]);

  const signOut = useCallback(async () => {
    const currentToken = sessionToken;
    clearSession();
    if (currentToken) {
      try {
        await logoutSession(currentToken);
      } catch {
        // Ignore network failure on logout
      }
    }
    toast("Signed out");
  }, [sessionToken, clearSession]);

  const getOwnerWriteContract = useCallback(async () => {
    if (!window.ethereum) {
      throw new Error("MetaMask is not installed.");
    }
    if (!account) {
      throw new Error("Connect your MetaMask wallet first.");
    }
    if (wrongNetwork) {
      throw new Error(
        `Wrong network. Switch MetaMask to ${TARGET_NETWORK_NAME}.`
      );
    }
    if (!activeContractAddress) {
      throw new Error("Contract address is not configured.");
    }
    const provider = new BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    return new Contract(activeContractAddress, AGENT_WALLET_ABI, signer);
  }, [account, wrongNetwork, activeContractAddress]);

  const tryLogOwnerTx = useCallback(
    async (txHash, label, tokenOverride = null) => {
      const token = tokenOverride || sessionToken;
      if (!token) {
        const msg =
          "Sign in with MetaMask to verify and log this confirmed transaction.";
        setPendingLogTxs((prev) => [
          { txHash, label, error: msg },
          ...prev.filter((item) => item.txHash !== txHash),
        ]);
        return { logged: false, error: msg };
      }

      try {
        await logVerifiedTransaction(txHash, token);
        setPendingLogTxs((prev) =>
          prev.filter((item) => item.txHash !== txHash)
        );
        return { logged: true, error: null };
      } catch (err) {
        const msg = getApiErrorMessage(err, "Backend log verification failed");
        setPendingLogTxs((prev) => [
          { txHash, label, error: msg },
          ...prev.filter((item) => item.txHash !== txHash),
        ]);
        return { logged: false, error: msg };
      }
    },
    [sessionToken]
  );

  const retryPendingLog = useCallback(
    async (txHash) => {
      const item = pendingLogTxs.find((p) => p.txHash === txHash);
      const label = item?.label || "Owner action";
      let token = sessionToken;
      if (!token) {
        token = await signIn();
        if (!token) return false;
      }
      const res = await tryLogOwnerTx(txHash, label, token);
      if (res.logged) {
        toast.success("Transaction verified and logged (no resend needed)");
        bumpRefresh();
        return true;
      }
      toast.error(`Log retry failed: ${res.error}`);
      return false;
    },
    [pendingLogTxs, sessionToken, signIn, tryLogOwnerTx, bumpRefresh]
  );

  const dismissPendingLog = useCallback((txHash) => {
    setPendingLogTxs((prev) => prev.filter((item) => item.txHash !== txHash));
  }, []);

  /**
   * Executes an owner-only contract call directly via MetaMask.
   * Never sends a second transaction if backend logging fails afterward.
   */
  const executeOwnerAction = useCallback(
    async (label, invokeContract) => {
      const contract = await getOwnerWriteContract();
      const tx = await invokeContract(contract);
      toast.loading(`${label}: waiting for confirmation...`, {
        id: "owner-tx",
      });

      const receipt = await tx.wait();
      toast.dismiss("owner-tx");

      if (!receipt || receipt.status !== 1) {
        throw new Error(`${label} transaction reverted on-chain.`);
      }

      const txHash = receipt.hash || tx.hash;
      toast.success(`${label} confirmed on-chain`);
      await loadAccountState(account);
      bumpRefresh();

      const logRes = await tryLogOwnerTx(txHash, label);
      if (!logRes.logged) {
        toast.error(
          `${label} succeeded on-chain, but logging failed. Use "Retry Log" — do NOT resend the transaction.`
        );
      } else {
        bumpRefresh();
      }

      return { txHash, logged: logRes.logged, logError: logRes.error };
    },
    [
      getOwnerWriteContract,
      loadAccountState,
      account,
      bumpRefresh,
      tryLogOwnerTx,
    ]
  );

  const value = useMemo(
    () => ({
      hasMetaMask,
      account,
      signerBalance,
      chainId,
      wrongNetwork,
      connecting,
      walletError,
      targetChainId: TARGET_CHAIN_ID,
      targetNetworkName: TARGET_NETWORK_NAME,
      contractAddress: activeContractAddress,
      contractData,
      contractLoading,
      contractError,
      refreshKey,
      isOwner,
      isAgent,
      sessionToken,
      sessionUser,
      authenticating,
      pendingLogTxs,
      connectWallet,
      switchToTargetNetwork,
      signIn,
      signOut,
      refreshContractData,
      bumpRefresh,
      executeOwnerAction,
      retryPendingLog,
      dismissPendingLog,
    }),
    [
      hasMetaMask,
      account,
      signerBalance,
      chainId,
      wrongNetwork,
      connecting,
      walletError,
      activeContractAddress,
      contractData,
      contractLoading,
      contractError,
      refreshKey,
      isOwner,
      isAgent,
      sessionToken,
      sessionUser,
      authenticating,
      pendingLogTxs,
      connectWallet,
      switchToTargetNetwork,
      signIn,
      signOut,
      refreshContractData,
      bumpRefresh,
      executeOwnerAction,
      retryPendingLog,
      dismissPendingLog,
    ]
  );

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside WalletProvider");
  }
  return ctx;
}
