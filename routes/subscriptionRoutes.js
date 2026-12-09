const express = require("express");

const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
  createPlan,
  getPlans,
  getMySubscription,
  updateGooglePlayPlan,
} = require("../controllers/subscriptionController");


// ==============================
// ADMIN: Create plan
// ==============================
router.post(
  "/plan",
  protect,
  createPlan
);


// ==============================
// ADMIN: Update Google Play product mapping for an existing plan
// ==============================
router.patch(
  "/plan/:planId/google-play",
  protect,
  updateGooglePlayPlan
);


// ==============================
// PUBLIC: View plans
// ==============================
router.get(
  "/plans",
  getPlans
);


// ==============================
// EMPLOYER: Get my subscription
// ==============================
router.get(
  "/my-subscription",
  protect,
  getMySubscription
);


module.exports = router;