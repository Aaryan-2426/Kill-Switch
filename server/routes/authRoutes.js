const express = require("express");
const router = express.Router();
const {
  requestChallenge,
  verifySignature,
  getSession,
  logout,
} = require("../controllers/authController");

function resolveRequireAuth(req, res, next) {
  const mw = req.app?.locals?.requireAuth;
  return mw(req, res, next);
}

router.post("/challenge", requestChallenge);
router.post("/verify", verifySignature);
router.get("/me", resolveRequireAuth, getSession);
router.post("/logout", resolveRequireAuth, logout);

module.exports = router;
