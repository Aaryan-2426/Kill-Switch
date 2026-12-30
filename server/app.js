require("dotenv").config();
const walletRoutes = require("./routes/walletRoutes");
const freezeRoutes = require("./routes/freezeRoutes");
const policyRoutes = require("./routes/policyRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const agentRoutes = require("./routes/agentRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const logRoutes = require("./routes/logRoutes");
const alertRoutes = require("./routes/alertRoutes");

const express = require("express");
const cors = require("cors");
const path = require("path");

const connectDB = require("./config/db");

const app = express();

// Connect MongoDB
connectDB();

// Middleware
app.use(cors());
app.use(express.json());

// 1. API Routes under /api
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Server is healthy",
  });
});

app.use("/api/wallet", walletRoutes);
app.use("/api/freeze", freezeRoutes);
app.use("/api/policy", policyRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/agent", agentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/logs", logRoutes);
app.use("/api/alerts", alertRoutes);

// 2. Static frontend serving
app.use(express.static(path.join(__dirname, "../client/dist")));

// 3. SPA catch-all route for frontend client-side routing (any route not starting with /api)
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, "../client/dist/index.html"));
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
});