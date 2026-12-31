import MainLayout from "../layouts/MainLayout";
import TransactionHistory from "../components/Tables/TransactionHistory";

function Transactions() {
  return (
    <MainLayout>
      <div className="mb-8">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
          Transactions
        </h1>
        <p className="text-gray-400 mt-2">
          Verified database records and raw emitted smart-contract events
          (classified strictly by event, never receipt status alone).
        </p>
      </div>

      <TransactionHistory />
    </MainLayout>
  );
}

export default Transactions;
