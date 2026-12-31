require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");

const connectDB = require("./config/db");
const { defaultAuthService } = require("./middleware/auth");
const {
  securityHeaders,
  createRateLimiter,
  apiNotFoundHandler,
  errorHandler,
} = require("./middleware/security");

const authRoutes = require("./routes/authRoutes");
const walletRoutes = require("./routes/walletRoutes");
const freezeRoutes = require("./routes/freezeRoutes");
const policyRoutes = require("./routes/policyRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const agentRoutes = require("./routes/agentRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const logRoutes = require("./routes/logRoutes");
const alertRoutes = require("./routes/alertRoutes");

function createApp(deps = {}) {
  const app = express();

  const authService = deps.authService || defaultAuthService;
  app.locals.authService = authService;
  app.locals.requireAuth = deps.requireAuth || authService.requireAuth;

  if (deps.blockchainClient) app.locals.blockchainClient = deps.blockchainClient;
  if (deps.idempotencyStore) app.locals.idempotencyStore = deps.idempotencyStore;
  if (deps.geminiEvaluator) app.locals.geminiEvaluator = deps.geminiEvaluator;
  if (deps.isDbConnected) app.locals.isDbConnected = deps.isDbConnected;
  if (deps.TransactionModel) app.locals.TransactionModel = deps.TransactionModel;
  if (deps.LogModel) app.locals.LogModel = deps.LogModel;
  if (deps.AlertModel) app.locals.AlertModel = deps.AlertModel;

  // Security headers
  app.use(securityHeaders);

  // Restricted CORS
  const allowedOrigins = (
    process.env.CLIENT_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173"
  )
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS"));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "64kb" }));

  // Rate limiting for API endpoints
  if (deps.enableRateLimit !== false) {
    app.use("/api", createRateLimiter({ windowMs: 60 * 1000, max: 120 }));
    app.use("/api/auth", createRateLimiter({ windowMs: 60 * 1000, max: 20 }));
    app.use(
      "/api/agent",
      createRateLimiter({ windowMs: 60 * 1000, max: 20 })
    );
  }

  // Health check
  app.get("/api/health", (req, res) => {
    const dbCheck = req.app.locals.isDbConnected || connectDB.isDbConnected;
    const defaultContract = require("./config/blockchain");
    const chain = req.app.locals.blockchainClient || defaultContract.getClient();

    res.json({
      success: true,
      message: "Server is healthy",
      dbConnected: dbCheck(),
      blockchainConfigured: chain.configured,
      hasAgentSigner: chain.hasAgentSigner,
    });
  });

  // API routes
  app.use("/api/auth", authRoutes);
  app.use("/api/wallet", walletRoutes);
  app.use("/api/freeze", freezeRoutes);
  app.use("/api/policy", policyRoutes);
  app.use("/api/transactions", transactionRoutes);
  app.use("/api/agent", agentRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/logs", logRoutes);
  app.use("/api/alerts", alertRoutes);

  app.use("/api", apiNotFoundHandler);

  // Serve built frontend if present
  const distDir = path.join(__dirname, "../client/dist");
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.use(errorHandler);
  return app;
}

const app = createApp();

if (require.main === module) {
  connectDB();
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Server running on port ${PORT}`);
  });
}

module.exports = {
  app,
  createApp,
};
