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

// 1. Health Check & API Routes FIRST (before static serving and catch-all)
app.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "Server is healthy",
  });
});

app.use("/wallet", walletRoutes);
app.use("/freeze", freezeRoutes);
app.use("/policy", policyRoutes);
app.use("/transactions", transactionRoutes);
app.use("/agent", agentRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/logs", logRoutes);
app.use("/alerts", alertRoutes);

// 2. Static frontend serving AFTER API routes
app.use(express.static(path.join(__dirname, "../client/dist")));

// 3. SPA catch-all route LAST (excluding API paths)
app.get(/^(?!\/(wallet|freeze|policy|transactions|agent|dashboard|logs|alerts|health)).*/, (req, res) => {
  res.sendFile(path.join(__dirname, "../client/dist/index.html"));
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
});