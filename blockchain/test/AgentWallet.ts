import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

function classifyTransferReceipt(
  contract: Awaited<ReturnType<typeof deployFixture>>["wallet"],
  receipt: NonNullable<
    Awaited<
      ReturnType<
        Awaited<ReturnType<typeof deployFixture>>["wallet"]["secureTransfer"]
      >
    >["wait"] extends (...args: never[]) => Promise<infer R>
      ? R
      : never
  >
): { outcome: "ALLOWED" | "BLOCKED" | "UNKNOWN"; reason: string | null } {
  let executed = false;
  let blockReason: string | null = null;

  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (!parsed) continue;
      if (parsed.name === "TransferExecuted") {
        executed = true;
      } else if (parsed.name === "TransferBlocked") {
        blockReason = String(parsed.args.reason);
      }
    } catch {
      // Ignore logs from other contracts
    }
  }

  if (executed) return { outcome: "ALLOWED", reason: null };
  if (blockReason !== null) return { outcome: "BLOCKED", reason: blockReason };
  return { outcome: "UNKNOWN", reason: null };
}

async function deployFixture() {
  const [owner, allowed1, allowed2, stranger, agent] =
    await ethers.getSigners();
  const wallet = await ethers.deployContract("AgentWallet");
  await wallet.waitForDeployment();

  await (await wallet.connect(owner).changeAgent(agent.address)).wait();
  await (await wallet.connect(owner).addAllowed(allowed1.address)).wait();
  await (await wallet.connect(owner).addAllowed(allowed2.address)).wait();
  await (
    await owner.sendTransaction({
      to: await wallet.getAddress(),
      value: ethers.parseEther("20"),
    })
  ).wait();

  return { wallet, owner, allowed1, allowed2, stranger, agent };
}

describe("AgentWallet", function () {
  it("sets expected defaults and tracks allowed wallets", async function () {
    const { wallet, owner, allowed1, allowed2, agent } =
      await networkHelpers.loadFixture(deployFixture);

    expect(await wallet.owner()).to.equal(owner.address);
    expect(await wallet.aiAgent()).to.equal(agent.address);
    expect(await wallet.dailyLimit()).to.equal(ethers.parseEther("10"));
    expect(await wallet.frozen()).to.equal(false);
    expect(await wallet.autoFreezeEnabled()).to.equal(true);
    expect(await wallet.getContractBalance()).to.equal(ethers.parseEther("20"));
    expect(await wallet.getRemainingDailyLimit()).to.equal(
      ethers.parseEther("10")
    );
    expect(await wallet.getAllowedWallets()).to.deep.equal([
      allowed1.address,
      allowed2.address,
    ]);
  });

  it("blocks agent and stranger from changing rules, allowlist, agent, or freeze state", async function () {
    const { wallet, agent, stranger, allowed1 } =
      await networkHelpers.loadFixture(deployFixture);

    for (const caller of [agent, stranger]) {
      await expect(
        wallet.connect(caller).changeLimit(ethers.parseEther("50"))
      ).to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");

      await expect(
        wallet.connect(caller).addAllowed(stranger.address)
      ).to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");

      await expect(
        wallet.connect(caller).removeAllowed(allowed1.address)
      ).to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");

      await expect(
        wallet.connect(caller).changeAgent(stranger.address)
      ).to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");

      await expect(
        wallet.connect(caller).freeze()
      ).to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");

      await expect(
        wallet.connect(caller).unfreeze()
      ).to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");

      await expect(
        wallet.connect(caller).setAutoFreeze(false)
      ).to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");

      await expect(
        wallet
          .connect(caller)
          .emergencyWithdraw(stranger.address, ethers.parseEther("1"))
      ).to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");
    }
  });

  it("reverts secureTransfer when called by an unauthorized address", async function () {
    const { wallet, stranger, allowed1 } =
      await networkHelpers.loadFixture(deployFixture);

    await expect(
      wallet
        .connect(stranger)
        .secureTransfer(allowed1.address, ethers.parseEther("1"))
    ).to.be.revertedWith("Not authorized");
  });

  it("validates zero addresses and zero amounts", async function () {
    const { wallet, owner, allowed1 } =
      await networkHelpers.loadFixture(deployFixture);

    await expect(
      wallet.connect(owner).changeAgent(ethers.ZeroAddress)
    ).to.be.revertedWith("Invalid agent address");

    await expect(
      wallet.connect(owner).addAllowed(ethers.ZeroAddress)
    ).to.be.revertedWith("Invalid wallet address");

    await expect(wallet.connect(owner).changeLimit(0n)).to.be.revertedWith(
      "Limit must be greater than zero"
    );

    await expect(
      wallet
        .connect(owner)
        .secureTransfer(ethers.ZeroAddress, ethers.parseEther("1"))
    ).to.be.revertedWith("Invalid receiver");

    await expect(
      wallet.connect(owner).secureTransfer(allowed1.address, 0n)
    ).to.be.revertedWith("Amount must be greater than zero");

    await expect(
      wallet
        .connect(owner)
        .emergencyWithdraw(ethers.ZeroAddress, ethers.parseEther("1"))
    ).to.be.revertedWith("Invalid receiver");
  });

  it("supports fractional ETH daily limits in wei and allowlist removal", async function () {
    const { wallet, owner, agent, allowed1, allowed2 } =
      await networkHelpers.loadFixture(deployFixture);

    await (
      await wallet.connect(owner).changeLimit(ethers.parseEther("0.5"))
    ).wait();
    expect(await wallet.dailyLimit()).to.equal(ethers.parseEther("0.5"));

    const tx = await wallet
      .connect(agent)
      .secureTransfer(allowed1.address, ethers.parseEther("0.25"));
    const receipt = await tx.wait();
    expect(receipt).to.not.equal(null);
    expect(classifyTransferReceipt(wallet, receipt!)).to.deep.equal({
      outcome: "ALLOWED",
      reason: null,
    });
    expect(await wallet.getRemainingDailyLimit()).to.equal(
      ethers.parseEther("0.25")
    );

    await (await wallet.connect(owner).removeAllowed(allowed1.address)).wait();
    expect(await wallet.allowlist(allowed1.address)).to.equal(false);
    expect(await wallet.getAllowedWallets()).to.deep.equal([allowed2.address]);
  });

  it("allows agent transfers within daily limit and resets after 24 hours", async function () {
    const { wallet, owner, agent, allowed1 } =
      await networkHelpers.loadFixture(deployFixture);

    await (
      await wallet.connect(owner).changeLimit(ethers.parseEther("5"))
    ).wait();

    const balBefore = await ethers.provider.getBalance(allowed1.address);
    const tx = await wallet
      .connect(agent)
      .secureTransfer(allowed1.address, ethers.parseEther("4"));
    const receipt = await tx.wait();

    expect(classifyTransferReceipt(wallet, receipt!)).to.deep.equal({
      outcome: "ALLOWED",
      reason: null,
    });
    expect(await ethers.provider.getBalance(allowed1.address)).to.equal(
      balBefore + ethers.parseEther("4")
    );
    expect(await wallet.spentToday()).to.equal(ethers.parseEther("4"));
    expect(await wallet.getRemainingDailyLimit()).to.equal(
      ethers.parseEther("1")
    );

    // Advance clock by 1 full day
    await networkHelpers.time.increase(24 * 60 * 60);
    expect(await wallet.getCurrentSpentToday()).to.equal(0n);
    expect(await wallet.getRemainingDailyLimit()).to.equal(
      ethers.parseEther("5")
    );

    const tx2 = await wallet
      .connect(agent)
      .secureTransfer(allowed1.address, ethers.parseEther("3"));
    const receipt2 = await tx2.wait();
    expect(classifyTransferReceipt(wallet, receipt2!)).to.deep.equal({
      outcome: "ALLOWED",
      reason: null,
    });
    expect(await wallet.getRemainingDailyLimit()).to.equal(
      ethers.parseEther("2")
    );
  });

  it("auto-freezes persistently on unallowed receiver even though tx receipt succeeds", async function () {
    const { wallet, agent, stranger } =
      await networkHelpers.loadFixture(deployFixture);

    const strangerBefore = await ethers.provider.getBalance(stranger.address);
    const contractBefore = await wallet.getContractBalance();

    const tx = await wallet
      .connect(agent)
      .secureTransfer(stranger.address, ethers.parseEther("1"));
    const receipt = await tx.wait();

    // Receipt status is 1 (tx did NOT revert), so freeze persists on-chain!
    expect(receipt!.status).to.equal(1);
    expect(await wallet.frozen()).to.equal(true);
    expect(await wallet.getContractBalance()).to.equal(contractBefore);
    expect(await ethers.provider.getBalance(stranger.address)).to.equal(
      strangerBefore
    );

    // Event inspection must show BLOCKED, never ALLOWED
    expect(classifyTransferReceipt(wallet, receipt!)).to.deep.equal({
      outcome: "BLOCKED",
      reason: "Receiver not allowed",
    });

    await expect(tx)
      .to.emit(wallet, "PolicyViolation")
      .withArgs(
        agent.address,
        stranger.address,
        ethers.parseEther("1"),
        "Receiver not allowed"
      );
    await expect(tx)
      .to.emit(wallet, "WalletFrozen")
      .withArgs(await wallet.getAddress());
    await expect(tx).to.not.emit(wallet, "TransferExecuted");
  });

  it("auto-freezes persistently on daily limit violation (including huge uint256 amounts)", async function () {
    const { wallet, agent, allowed1 } =
      await networkHelpers.loadFixture(deployFixture);

    const tx = await wallet
      .connect(agent)
      .secureTransfer(allowed1.address, ethers.parseEther("11"));
    const receipt = await tx.wait();

    expect(receipt!.status).to.equal(1);
    expect(await wallet.frozen()).to.equal(true);
    expect(classifyTransferReceipt(wallet, receipt!)).to.deep.equal({
      outcome: "BLOCKED",
      reason: "Daily limit exceeded",
    });
    await expect(tx).to.not.emit(wallet, "TransferExecuted");

    // Test overflow safety on MaxUint256 with a fresh fixture
    const fresh = await networkHelpers.loadFixture(deployFixture);
    const txMax = await fresh.wallet
      .connect(fresh.agent)
      .secureTransfer(fresh.allowed1.address, ethers.MaxUint256);
    const receiptMax = await txMax.wait();

    expect(receiptMax!.status).to.equal(1);
    expect(await fresh.wallet.frozen()).to.equal(true);
    expect(classifyTransferReceipt(fresh.wallet, receiptMax!)).to.deep.equal({
      outcome: "BLOCKED",
      reason: "Daily limit exceeded",
    });
  });

  it("blocks transfers while frozen and resumes only after owner unfreezes", async function () {
    const { wallet, owner, agent, allowed1 } =
      await networkHelpers.loadFixture(deployFixture);

    await (await wallet.connect(owner).freeze()).wait();
    expect(await wallet.frozen()).to.equal(true);

    const txBlocked = await wallet
      .connect(agent)
      .secureTransfer(allowed1.address, ethers.parseEther("1"));
    const receiptBlocked = await txBlocked.wait();

    expect(receiptBlocked!.status).to.equal(1);
    expect(classifyTransferReceipt(wallet, receiptBlocked!)).to.deep.equal({
      outcome: "BLOCKED",
      reason: "Wallet frozen",
    });
    await expect(txBlocked).to.not.emit(wallet, "TransferExecuted");

    // Agent still cannot unfreeze
    await expect(
      wallet.connect(agent).unfreeze()
    ).to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");

    // Owner unfreezes, then transfer works
    await (await wallet.connect(owner).unfreeze()).wait();
    const txOk = await wallet
      .connect(agent)
      .secureTransfer(allowed1.address, ethers.parseEther("1"));
    const receiptOk = await txOk.wait();
    expect(classifyTransferReceipt(wallet, receiptOk!)).to.deep.equal({
      outcome: "ALLOWED",
      reason: null,
    });
  });

  it("blocks without freezing when autoFreezeEnabled is turned off by owner", async function () {
    const { wallet, owner, agent, stranger } =
      await networkHelpers.loadFixture(deployFixture);

    await (await wallet.connect(owner).setAutoFreeze(false)).wait();

    const tx = await wallet
      .connect(agent)
      .secureTransfer(stranger.address, ethers.parseEther("1"));
    const receipt = await tx.wait();

    expect(receipt!.status).to.equal(1);
    expect(await wallet.frozen()).to.equal(false);
    expect(classifyTransferReceipt(wallet, receipt!)).to.deep.equal({
      outcome: "BLOCKED",
      reason: "Receiver not allowed",
    });
    await expect(tx).to.emit(wallet, "PolicyViolation");
    await expect(tx).to.not.emit(wallet, "WalletFrozen");
  });

  it("reverts on insufficient contract balance without freezing", async function () {
    const { wallet, owner, agent, allowed1 } =
      await networkHelpers.loadFixture(deployFixture);

    await (
      await wallet.connect(owner).changeLimit(ethers.parseEther("50"))
    ).wait();

    await expect(
      wallet
        .connect(agent)
        .secureTransfer(allowed1.address, ethers.parseEther("25"))
    ).to.be.revertedWith("Insufficient balance");

    expect(await wallet.frozen()).to.equal(false);
  });

  it("allows owner emergencyWithdraw even while wallet is frozen", async function () {
    const { wallet, owner, allowed1 } =
      await networkHelpers.loadFixture(deployFixture);

    await (await wallet.connect(owner).freeze()).wait();
    const before = await ethers.provider.getBalance(allowed1.address);

    await expect(
      wallet
        .connect(owner)
        .emergencyWithdraw(allowed1.address, ethers.parseEther("5"))
    )
      .to.emit(wallet, "EmergencyWithdrawal")
      .withArgs(allowed1.address, ethers.parseEther("5"));

    expect(await ethers.provider.getBalance(allowed1.address)).to.equal(
      before + ethers.parseEther("5")
    );
    expect(await wallet.getContractBalance()).to.equal(ethers.parseEther("15"));
  });
});
