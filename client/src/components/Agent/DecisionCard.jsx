function DecisionCard({ result }) {
  if (!result) {
    return (
      <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800 text-gray-400">
        Submit a transfer request to see rule validation, Gemini AI evaluation,
        and verified on-chain event outcome.
      </div>
    );
  }

  const evaluation = result.evaluation || result.ai || null;
  const policy = result.policy || null;
  const outcome = result.outcome || (result.success ? "ALLOWED" : "BLOCKED");
  const label =
    result.label ||
    (result.autoFrozen
      ? "Auto-Frozen On-Chain"
      : result.blockedBy === "AI"
      ? "Blocked by AI"
      : outcome === "ALLOWED"
      ? "Allowed"
      : "Blocked");

  const badgeClass =
    outcome === "ALLOWED"
      ? "bg-green-500/20 text-green-300 border-green-500/40"
      : result.autoFrozen
      ? "bg-red-600 text-white border-red-500"
      : result.blockedBy === "AI"
      ? "bg-purple-500/20 text-purple-300 border-purple-500/40"
      : "bg-red-500/20 text-red-300 border-red-500/40";

  return (
    <div className="bg-zinc-900 rounded-xl p-8 border border-cyan-500/20 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h2 className="text-2xl font-bold text-cyan-400">
          Security Decision Report
        </h2>
        <span
          className={`px-4 py-1.5 rounded-full text-sm font-bold border ${badgeClass}`}
        >
          {label}
        </span>
      </div>

      <div className="space-y-4 text-sm">
        {evaluation ? (
          <>
            <div className="flex justify-between border-b border-zinc-800 pb-2">
              <span className="text-gray-400">Risk Score</span>
              <span
                className={`font-bold ${
                  evaluation.risk >= 80
                    ? "text-red-400"
                    : evaluation.risk >= 40
                    ? "text-yellow-400"
                    : "text-green-400"
                }`}
              >
                {evaluation.risk}/100
              </span>
            </div>

            <div className="flex justify-between border-b border-zinc-800 pb-2">
              <span className="text-gray-400">Source</span>
              <span className="font-mono text-gray-200">
                {evaluation.source || "unknown"}
                {evaluation.model ? ` (${evaluation.model})` : ""}
              </span>
            </div>

            <div className="flex justify-between gap-6 border-b border-zinc-800 pb-2">
              <span className="text-gray-400 shrink-0">Reason</span>
              <span className="text-right font-medium text-gray-100">
                {evaluation.reason || result.message || "--"}
              </span>
            </div>
          </>
        ) : (
          <div className="flex justify-between gap-6 border-b border-zinc-800 pb-2">
            <span className="text-gray-400">Message</span>
            <span className="text-right font-medium text-red-300">
              {result.message || "Request failed"}
            </span>
          </div>
        )}

        {policy && (
          <div className="flex justify-between border-b border-zinc-800 pb-2">
            <span className="text-gray-400">Policy Status</span>
            <span
              className={`font-bold ${
                policy.allowed ? "text-green-400" : "text-red-400"
              }`}
            >
              {policy.allowed ? "PASSED" : "BLOCKED"}
            </span>
          </div>
        )}

        {Array.isArray(result.events) && result.events.length > 0 && (
          <div className="flex justify-between gap-6 border-b border-zinc-800 pb-2">
            <span className="text-gray-400 shrink-0">On-Chain Events</span>
            <span className="text-right font-mono text-cyan-300">
              {result.events.join(", ")}
            </span>
          </div>
        )}

        {result.transferHash && (
          <div className="pt-2">
            <p className="text-gray-400 mb-2">Transaction Hash</p>
            <div className="bg-zinc-950 rounded-lg p-3 break-all text-cyan-400 font-mono text-xs">
              {result.transferHash}
            </div>
          </div>
        )}

        {result.dbSaved === false && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 text-amber-200 text-xs">
            Note: MongoDB is currently offline, so this result was not saved to
            database history (on-chain state is still authoritative).
          </div>
        )}

        {result.blockedBy === "AI" && !result.autoFrozen && (
          <div className="mt-4 p-4 rounded-xl bg-purple-900/30 border border-purple-500/50 text-purple-200 text-sm">
            Blocked by AI only — no blockchain transaction was sent and the
            wallet was NOT frozen.
          </div>
        )}

        {result.autoFrozen && (
          <div className="mt-4 p-4 rounded-xl bg-red-600 text-center text-lg font-bold">
            Emergency Kill Switch Auto-Activated On-Chain
          </div>
        )}
      </div>
    </div>
  );
}

export default DecisionCard;
