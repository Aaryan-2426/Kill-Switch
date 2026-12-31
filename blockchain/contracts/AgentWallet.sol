// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract AgentWallet is Ownable, ReentrancyGuard {
    address public aiAgent;
    uint256 public dailyLimit = 10 ether;
    uint256 public spentToday;
    uint256 public lastResetDay;
    bool public frozen;
    bool public autoFreezeEnabled = true;

    mapping(address => bool) public allowlist;
    address[] private _allowedWallets;
    mapping(address => uint256) private _allowedIndex; // 1-based index for O(1) removal

    event WalletFrozen(address indexed triggeredBy);
    event WalletUnfrozen(address indexed owner);
    event AutoFreezeToggled(bool enabled);
    event AllowedWalletAdded(address indexed wallet);
    event AllowedWalletRemoved(address indexed wallet);
    event DailyLimitChanged(uint256 newLimitWei);
    event AgentChanged(address indexed newAgent);
    event TransferExecuted(address indexed to, uint256 amount);
    event TransferBlocked(address indexed to, uint256 amount, string reason);
    event PolicyViolation(
        address indexed triggeredBy,
        address indexed to,
        uint256 amount,
        string reason
    );
    event EmergencyWithdrawal(address indexed to, uint256 amount);
    event Deposit(address indexed from, uint256 amount);

    modifier onlyOwnerOrAgent() {
        require(
            msg.sender == owner() ||
                (aiAgent != address(0) && msg.sender == aiAgent),
            "Not authorized"
        );
        _;
    }

    constructor() Ownable(msg.sender) {
        lastResetDay = block.timestamp / 1 days;
    }

    function changeAgent(address _agent) external onlyOwner {
        require(_agent != address(0), "Invalid agent address");
        aiAgent = _agent;
        emit AgentChanged(_agent);
    }

    /// @notice Updates the daily spending limit in wei (supports fractional ETH).
    function changeLimit(uint256 _limitWei) external onlyOwner {
        require(_limitWei > 0, "Limit must be greater than zero");
        dailyLimit = _limitWei;
        emit DailyLimitChanged(_limitWei);
    }

    function addAllowed(address _wallet) external onlyOwner {
        require(_wallet != address(0), "Invalid wallet address");
        if (!allowlist[_wallet]) {
            allowlist[_wallet] = true;
            _allowedWallets.push(_wallet);
            _allowedIndex[_wallet] = _allowedWallets.length;
            emit AllowedWalletAdded(_wallet);
        }
    }

    function removeAllowed(address _wallet) external onlyOwner {
        require(_wallet != address(0), "Invalid wallet address");
        if (allowlist[_wallet]) {
            allowlist[_wallet] = false;
            uint256 idx = _allowedIndex[_wallet];
            uint256 lastIdx = _allowedWallets.length;

            if (idx != lastIdx) {
                address lastWallet = _allowedWallets[lastIdx - 1];
                _allowedWallets[idx - 1] = lastWallet;
                _allowedIndex[lastWallet] = idx;
            }

            _allowedWallets.pop();
            delete _allowedIndex[_wallet];
            emit AllowedWalletRemoved(_wallet);
        }
    }

    function getAllowedWallets() external view returns (address[] memory) {
        return _allowedWallets;
    }

    function getCurrentSpentToday() public view returns (uint256) {
        uint256 currentDay = block.timestamp / 1 days;
        if (currentDay > lastResetDay) {
            return 0;
        }
        return spentToday;
    }

    function getRemainingDailyLimit() external view returns (uint256) {
        uint256 currentSpent = getCurrentSpentToday();
        if (currentSpent >= dailyLimit) {
            return 0;
        }
        return dailyLimit - currentSpent;
    }

    function getContractBalance() external view returns (uint256) {
        return address(this).balance;
    }

    function freeze() external onlyOwner {
        frozen = true;
        emit WalletFrozen(msg.sender);
    }

    function unfreeze() external onlyOwner {
        frozen = false;
        emit WalletUnfrozen(msg.sender);
    }

    function setAutoFreeze(bool _enabled) external onlyOwner {
        autoFreezeEnabled = _enabled;
        emit AutoFreezeToggled(_enabled);
    }

    function _resetDailyLimit() internal {
        uint256 currentDay = block.timestamp / 1 days;
        if (currentDay > lastResetDay) {
            spentToday = 0;
            lastResetDay = currentDay;
        }
    }

    function _handlePolicyViolation(
        address _to,
        uint256 _amount,
        string memory _reason
    ) internal {
        emit PolicyViolation(msg.sender, _to, _amount, _reason);
        emit TransferBlocked(_to, _amount, _reason);

        if (autoFreezeEnabled && !frozen) {
            frozen = true;
            emit WalletFrozen(address(this));
        }
    }

    /**
     * @notice Executes an ETH transfer subject to freeze, allowlist, and daily limit rules.
     * @dev Policy violations intentionally do NOT revert so that an automatic freeze
     *      persists on-chain. Callers MUST inspect emitted events (TransferExecuted vs
     *      TransferBlocked) or the return value rather than relying on tx receipt status.
     */
    function secureTransfer(
        address payable _to,
        uint256 _amount
    ) external onlyOwnerOrAgent nonReentrant returns (bool) {
        require(_to != address(0), "Invalid receiver");
        require(_amount > 0, "Amount must be greater than zero");

        _resetDailyLimit();

        if (frozen) {
            emit TransferBlocked(_to, _amount, "Wallet frozen");
            return false;
        }

        if (!allowlist[_to]) {
            _handlePolicyViolation(_to, _amount, "Receiver not allowed");
            return false;
        }

        if (_amount > dailyLimit || spentToday > dailyLimit - _amount) {
            _handlePolicyViolation(_to, _amount, "Daily limit exceeded");
            return false;
        }

        require(address(this).balance >= _amount, "Insufficient balance");

        spentToday += _amount;

        (bool sent, ) = _to.call{value: _amount}("");
        require(sent, "ETH transfer failed");

        emit TransferExecuted(_to, _amount);
        return true;
    }

    /**
     * @notice Allows only the owner to withdraw funds (even if the wallet is frozen).
     */
    function emergencyWithdraw(
        address payable _to,
        uint256 _amount
    ) external onlyOwner nonReentrant {
        require(_to != address(0), "Invalid receiver");
        require(_amount > 0, "Amount must be greater than zero");
        require(address(this).balance >= _amount, "Insufficient balance");

        (bool sent, ) = _to.call{value: _amount}("");
        require(sent, "ETH transfer failed");

        emit EmergencyWithdrawal(_to, _amount);
    }

    receive() external payable {
        emit Deposit(msg.sender, msg.value);
    }
}
