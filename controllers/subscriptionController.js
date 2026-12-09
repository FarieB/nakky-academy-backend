const SubscriptionPlan = require("../models/SubscriptionPlan");

// ==========================================
// ADMIN: Create Subscription Plan
// ==========================================
exports.createPlan = async (req, res) => {
    try {

        if (req.user.role !== "admin") {
            return res.status(403).json({
                message: "Admin access only.",
            });
        }

        const {
            name,
            price,
            durationDays,
            description,
            googlePlayProductId,
            googlePlayBasePlanId,
            billingType,
        } = req.body;

        const existingPlan = await SubscriptionPlan.findOne({
            name,
        });

        if (existingPlan) {
            return res.status(400).json({
                message: "A subscription plan with this name already exists.",
            });
        }

        const plan = await SubscriptionPlan.create({
            name,
            price,
            durationDays,
            description,
            googlePlayProductId:
                String(googlePlayProductId || "").trim(),
            googlePlayBasePlanId:
                String(googlePlayBasePlanId || "").trim(),
            billingType:
                billingType === "one_time" ? "one_time" : "subscription",
        });

        return res.status(201).json({
            message: "Subscription plan created successfully.",
            plan,
        });

    } catch (error) {

        return res.status(500).json({
            message: error.message,
        });

    }
};


// ==========================================
// PUBLIC: Get Subscription Plans
// ==========================================
exports.getPlans = async (req, res) => {

    try {

        const plans = await SubscriptionPlan.find()
            .sort({
                price: 1,
            });

        return res.json(plans);

    } catch (error) {

        return res.status(500).json({
            message: error.message,
        });

    }

};

// ==========================================
// EMPLOYER: Get My Subscription
// ==========================================
exports.getMySubscription = async (req, res) => {
    try {

        if (!req.user) {
            return res.status(401).json({
                message: "Not authorized.",
            });
        }

        if (req.user.role !== "employer") {
            return res.status(403).json({
                message: "Employer access only.",
            });
        }

        const user = await require("../models/user")
            .findById(req.user._id)
            .select(
                "_id subscriptionStatus subscriptionExpiry currentSubscription"
            );

        if (!user) {
            return res.status(404).json({
                message: "User account not found.",
            });
        }

        return res.json({
            subscriptionStatus: user.subscriptionStatus || "inactive",
            subscriptionExpiry: user.subscriptionExpiry || null,
            currentSubscription: user.currentSubscription || null,
        });

    } catch (error) {

        console.error(
            "GET MY SUBSCRIPTION ERROR:",
            error
        );

        return res.status(500).json({
            message: error.message,
        });
    }
};

// ==========================================
// ADMIN: Update Google Play product mapping
// for an existing subscription plan.
// ==========================================
exports.updateGooglePlayPlan = async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({ message: "Admin access only." });
        }

        const plan = await SubscriptionPlan.findById(req.params.planId);
        if (!plan) {
            return res.status(404).json({ message: "Subscription plan not found." });
        }

        const { googlePlayProductId, googlePlayBasePlanId, billingType } = req.body;

        if (googlePlayProductId !== undefined) {
            plan.googlePlayProductId = String(googlePlayProductId || "").trim();
        }
        if (googlePlayBasePlanId !== undefined) {
            plan.googlePlayBasePlanId = String(googlePlayBasePlanId || "").trim();
        }
        if (billingType !== undefined) {
            if (!["subscription", "one_time"].includes(billingType)) {
                return res.status(400).json({ message: "billingType must be subscription or one_time." });
            }
            plan.billingType = billingType;
        }

        await plan.save();
        return res.json({ message: "Google Play plan mapping updated.", plan });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
