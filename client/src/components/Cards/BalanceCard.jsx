import { FaEthereum } from "react-icons/fa";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { BrowserProvider, formatEther } from "ethers";
import { getWallet } from "../../services/walletService";

function BalanceCard() {

  const [balance, setBalance] = useState("100.0");

  useEffect(() => {

    async function loadBalance() {

      try {
        if (window.ethereum) {
          const provider = new BrowserProvider(window.ethereum);
          const signer = await provider.getSigner();
          const address = await signer.getAddress();
          const bal = await provider.getBalance(address);
          setBalance(Number(formatEther(bal)).toFixed(4));
          return;
        }
        const data = await getWallet();
        if (data && data.balance) {
          setBalance(data.balance);
        }
      } catch (err) {
        console.log(err);
      }

    }

    loadBalance();

  }, []);

  return (
    <motion.div
  initial={{ opacity: 0, y: 30 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.4 }}
  whileHover={{ scale: 1.05 }}
  whileTap={{ scale: 0.98 }}
  className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 shadow-lg hover:shadow-cyan-500/40 hover:border-cyan-500 hover:-translate-y-1 transition-all duration-300"
>

      <div className="flex items-center justify-between">
        <h3 className="text-gray-400">Balance</h3>
        <FaEthereum className="text-cyan-400 text-xl" />
      </div>

      <p className="text-cyan-400 mt-3 font-semibold text-lg">
        {balance} ETH
      </p>

    </motion.div>
  );
}

export default BalanceCard;