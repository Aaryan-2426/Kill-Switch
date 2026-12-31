import MainLayout from "../layouts/MainLayout";
import { useState } from "react";
import LimitModal from "../components/Policies/LimitModal";
import AllowedWalletsModal from "../components/Policies/AllowedWalletsModal";
import DailyLimitCard from "../components/Cards/DailyLimitCard";
import AllowedWalletCard from "../components/Cards/AllowedWalletCard";
import FreezeCard from "../components/Cards/FreezeCard";
import ProtectionCard from "../components/Cards/ProtectionCard";
import PolicyControls from "../components/Common/PolicyControls";

function Policies() {
  const [openLimitModal, setOpenLimitModal] = useState(false);
  const [openWalletsModal, setOpenWalletsModal] = useState(false);

  return (
    <MainLayout>
      <div className="mb-8">
        <h1 className="text-4xl font-bold">Policies</h1>
        <p className="text-gray-400 mt-2">
          Live on-chain AgentWallet rules. Updates are signed directly with your
          MetaMask owner wallet.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <DailyLimitCard />
        <AllowedWalletCard />
        <FreezeCard />
        <ProtectionCard />
      </div>

      <PolicyControls
        openLimitModal={() => setOpenLimitModal(true)}
        openWalletsModal={() => setOpenWalletsModal(true)}
      />

      <LimitModal
        open={openLimitModal}
        onClose={() => setOpenLimitModal(false)}
      />
      <AllowedWalletsModal
        open={openWalletsModal}
        onClose={() => setOpenWalletsModal(false)}
      />
    </MainLayout>
  );
}

export default Policies;
