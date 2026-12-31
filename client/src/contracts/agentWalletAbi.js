export const AGENT_WALLET_ABI = [
  "function owner() view returns (address)",
  "function aiAgent() view returns (address)",
  "function dailyLimit() view returns (uint256)",
  "function spentToday() view returns (uint256)",
  "function frozen() view returns (bool)",
  "function autoFreezeEnabled() view returns (bool)",
  "function allowlist(address) view returns (bool)",
  "function getAllowedWallets() view returns (address[])",
  "function getCurrentSpentToday() view returns (uint256)",
  "function getRemainingDailyLimit() view returns (uint256)",
  "function getContractBalance() view returns (uint256)",
  "function changeAgent(address _agent)",
  "function changeLimit(uint256 _limitWei)",
  "function addAllowed(address _wallet)",
  "function removeAllowed(address _wallet)",
  "function freeze()",
  "function unfreeze()",
  "function setAutoFreeze(bool _enabled)",
  "function secureTransfer(address payable _to, uint256 _amount) returns (bool)",
  "function emergencyWithdraw(address payable _to, uint256 _amount)",
  "event WalletFrozen(address indexed triggeredBy)",
  "event WalletUnfrozen(address indexed owner)",
  "event AutoFreezeToggled(bool enabled)",
  "event AllowedWalletAdded(address indexed wallet)",
  "event AllowedWalletRemoved(address indexed wallet)",
  "event DailyLimitChanged(uint256 newLimitWei)",
  "event AgentChanged(address indexed newAgent)",
  "event TransferExecuted(address indexed to, uint256 amount)",
  "event TransferBlocked(address indexed to, uint256 amount, string reason)",
  "event PolicyViolation(address indexed triggeredBy, address indexed to, uint256 amount, string reason)",
  "event EmergencyWithdrawal(address indexed to, uint256 amount)",
  "event Deposit(address indexed from, uint256 amount)",
];

export const TARGET_CHAIN_ID = Number(import.meta.env.VITE_CHAIN_ID || 31337);
export const TARGET_NETWORK_NAME =
  import.meta.env.VITE_NETWORK_NAME ||
  (TARGET_CHAIN_ID === 11155111 ? "Sepolia Testnet" : "Hardhat Local");
export const CONTRACT_ADDRESS = (
  import.meta.env.VITE_CONTRACT_ADDRESS || ""
).trim();

export function getChainHex(chainId) {
  return `0x${Number(chainId).toString(16)}`;
}

export function getNetworkName(chainId) {
  if (!chainId) return "Not Connected";
  if (Number(chainId) === 31337) return "Hardhat Local (31337)";
  if (Number(chainId) === 11155111) return "Sepolia Testnet (11155111)";
  return `Chain ${chainId}`;
}

export function isUserRejectedError(err) {
  if (!err) return false;
  return (
    err.code === 4001 ||
    err.code === "ACTION_REJECTED" ||
    err?.info?.error?.code === 4001 ||
    /user rejected|user denied/i.test(err.message || "")
  );
}

export function formatWeb3Error(err) {
  if (isUserRejectedError(err)) {
    return "Request rejected in MetaMask.";
  }
  if (err?.code === -32002) {
    return "A MetaMask request is already pending. Open MetaMask to respond.";
  }
  if (err?.reason) {
    return err.reason;
  }
  if (err?.shortMessage) {
    return err.shortMessage;
  }
  return err?.response?.data?.message || err?.message || "Operation failed.";
}

export function shortenAddress(addr) {
  if (!addr || typeof addr !== "string" || addr.length < 10) return addr || "--";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}
