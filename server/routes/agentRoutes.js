const express = require("express");
const router = express.Router();
const { analyze } = require("../controllers/agentController");

function resolveRequireAuth(req, res, next) {
  const mw = req.app?.locals?.requireAuth;
  return mw(req, res, next);
}

router.post("/analyze", resolveRequireAuth, analyze);

module.exports = router;
