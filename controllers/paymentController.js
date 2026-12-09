const SubscriptionPlan =
    require("../models/SubscriptionPlan");

const Payment =
    require("../models/Payment");

const paymentService =
    require("../services/paymentService");


// =====================================================
// EMPLOYER SUBSCRIPTION PAYMENT
// =====================================================

exports.createSubscription = async (req, res) => {

    try {

        const { planId } =
            req.body;


        if (!planId) {

            return res.status(400).json({

                message:
                    "Subscription plan is required."

            });

        }


        const plan =
            await SubscriptionPlan.findById(
                planId
            );


        if (!plan) {

            return res.status(404).json({

                message:
                    "Subscription plan not found."

            });

        }


        const result =
            await paymentService.createSubscriptionPayment(

                req.user,

                plan._id

            );


        return res.status(201).json(
            result
        );

    }

    catch (err) {

        console.error(
            "CREATE SUBSCRIPTION ERROR:",
            err
        );


        return res.status(500).json({

            message:
                err.message

        });

    }

};


// =====================================================
// CANDIDATE VERIFICATION PAYMENT
// =====================================================

exports.createVerificationPayment =
    async (req, res) => {

        try {

            const result =
                await paymentService.createVerificationPayment(

                    req.user

                );


            return res.status(201).json(
                result
            );

        }

        catch (err) {

            console.error(
                "CREATE VERIFICATION PAYMENT ERROR:",
                err
            );


            return res.status(500).json({

                message:
                    err.message

            });

        }

    };


// =====================================================
// STUDENT COURSE PAYMENT
// =====================================================

exports.createCoursePayment =
    async (req, res) => {

        try {

            const { courseId } =
                req.body;


            if (!courseId) {

                return res.status(400).json({

                    message:
                        "Course ID is required."

                });

            }


            const result =
                await paymentService.createCoursePayment(

                    req.user,

                    courseId

                );


            return res.status(201).json(
                result
            );

        }

        catch (err) {

            console.error(
                "CREATE COURSE PAYMENT ERROR:",
                err
            );


            return res.status(500).json({

                message:
                    err.message

            });

        }

    };


// =====================================================
// GET STUDENT COURSE PAYMENT STATUS
// =====================================================

exports.getCoursePayment =
    async (req, res) => {

        try {

            const { courseId } =
                req.params;


            if (!courseId) {

                return res.status(400).json({

                    message:
                        "Course ID is required."

                });

            }


            const result =
                await paymentService.getCoursePayment(

                    req.user,

                    courseId

                );


            return res.json(result);

        }

        catch (err) {

            console.error(
                "GET COURSE PAYMENT ERROR:",
                err
            );


            return res.status(500).json({

                message:
                    err.message

            });

        }

    };


// =====================================================
// UPLOAD EFT PROOF OF PAYMENT
// =====================================================

exports.uploadProofOfPayment = async (req, res) => {

    try {

        const { paymentId } = req.body;


        // ===================================
        // CHECK PAYMENT ID
        // ===================================

        if (!paymentId) {

            return res.status(400).json({

                message: "Payment ID is required."

            });

        }


        // ===================================
        // CHECK FILE
        // ===================================

        if (!req.file) {

            return res.status(400).json({

                message: "Please select a proof of payment file."

            });

        }


        // ===================================
        // FIND PAYMENT
        // ===================================

        const payment = await Payment.findById(paymentId);


        if (!payment) {

            return res.status(404).json({

                message: "Payment not found."

            });

        }


        // ===================================
        // SECURITY CHECK
        // USER MUST OWN PAYMENT
        // ===================================

        if (
            payment.user.toString() !==
            req.user._id.toString()
        ) {

            return res.status(403).json({

                message:
                    "You are not authorised to upload proof for this payment."

            });

        }


        // ===================================
        // PAYMENT MUST BE EFT
        // ===================================

        if (payment.paymentMethod !== "eft") {

            return res.status(400).json({

                message:
                    "Proof of payment can only be uploaded for EFT payments."

            });

        }

        // ===================================
        // PAYMENT MUST STILL BE PENDING
        // ===================================

        if (payment.status !== "pending") {

            return res.status(400).json({

                message:
                    payment.status === "paid"
                        ? "This payment has already been approved."
                        : "This payment is no longer available for proof submission."

            });

        }


        // ===================================
        // SAVE PROOF
        // ===================================

        payment.proofOfPayment =
            `/uploads/proofs/${req.file.filename}`;

        payment.proofSubmittedAt =
            new Date();

        payment.proofStatus =
            "submitted";


        await payment.save();


        return res.status(200).json({

            message:
                "Proof of payment uploaded successfully. Your payment is now awaiting verification.",

            payment: {

                _id: payment._id,

                paymentReference:
                    payment.paymentReference,

                amount:
                    payment.amount,

                proofOfPayment:
                    payment.proofOfPayment,

                proofStatus:
                    payment.proofStatus

            }

        });

    }

    catch (err) {

        console.error(
            "UPLOAD PROOF ERROR:",
            err
        );

        return res.status(500).json({

            message:
                err.message ||
                "Failed to upload proof of payment."

        });

    }

};


// =====================================================
// GET MY PAYMENTS
// =====================================================

exports.getMyPayments =
    async (req, res) => {

        try {

            const payments =
                await Payment.find({

                    user:
                        req.user._id

                })
                    .sort({
                        createdAt: -1
                    });


            return res.json(
                payments
            );

        }

        catch (err) {

            return res.status(500).json({

                message:
                    err.message

            });

        }

    };


// =====================================================
// GET CANDIDATE MARKETPLACE SUBSCRIPTION STATUS
// =====================================================

exports.getCandidateSubscriptionStatus =
    async (req, res) => {

        try {

            const User =
                require("../models/user");

            const user =
                await User.findById(
                    req.user._id
                ).select(
                    "role subscriptionStatus subscriptionExpiry isVerified verificationStatus verifiedBadge hasPaidVerificationFee"
                );

            if (!user) {

                return res.status(404).json({
                    message:
                        "User account not found."
                });

            }

            if (user.role !== "candidate") {

                return res.status(403).json({
                    message:
                        "This endpoint is only available to candidates."
                });

            }

            const now = new Date();

            const active =
                user.subscriptionStatus === "active" &&
                user.subscriptionExpiry &&
                new Date(user.subscriptionExpiry) > now;

            return res.json({

                active,

                subscriptionStatus:
                    active
                        ? "active"
                        : "inactive",

                subscriptionExpiry:
                    user.subscriptionExpiry ||
                    null,

                isVerified:
                    user.isVerified,

                verificationStatus:
                    user.verificationStatus,

                verifiedBadge:
                    user.verifiedBadge,

                hasPaidVerificationFee:
                    user.hasPaidVerificationFee

            });

        } catch (err) {

            console.error(
                "GET CANDIDATE SUBSCRIPTION STATUS ERROR:",
                err
            );

            return res.status(500).json({
                message:
                    err.message ||
                    "Failed to retrieve candidate subscription status."
            });

        }

    };


// =====================================================
// ADMIN: GET ALL PAYMENTS
// =====================================================

exports.getAllPayments =
    async (req, res) => {

        try {

            const payments =
                await Payment.find()

                    .populate(
                        "user",
                        "name email role"
                    )

                    .populate(
                        "verifiedBy",
                        "name email"
                    )

                    .sort({

                        createdAt: -1

                    });


            return res.json(
                payments
            );

        }

        catch (err) {

            return res.status(500).json({

                message:
                    err.message

            });

        }

    };


// =====================================================
// ADMIN: APPROVE PAYMENT
// =====================================================

exports.approvePayment =
    async (req, res) => {

        try {

            const {

                adminNotes

            } = req.body;


            const payment =
                await paymentService.approvePayment(

                    req.params.paymentId,

                    req.user._id,

                    adminNotes

                );


            return res.json({

                message:
                    "Payment approved successfully.",

                payment

            });

        }

        catch (err) {

            console.error(
                "APPROVE PAYMENT ERROR:",
                err
            );


            return res.status(500).json({

                message:
                    err.message

            });

        }

    };


// =====================================================
// ADMIN: REJECT PAYMENT
// =====================================================

exports.rejectPayment =
    async (req, res) => {

        try {

            const {

                adminNotes

            } = req.body;


            const payment =
                await paymentService.rejectPayment(

                    req.params.paymentId,

                    req.user._id,

                    adminNotes

                );


            return res.json({

                message:
                    "Payment rejected.",

                    payment

            });

        }

        catch (err) {

            console.error(
                "REJECT PAYMENT ERROR:",
                err
            );


            return res.status(500).json({

                message:
                    err.message

            });

        }

    };


// =====================================================
// VERIFY GOOGLE PLAY PURCHASE
// =====================================================

exports.verifyGooglePlayPurchase = async (req, res) => {
    try {
        const result = await paymentService.verifyGooglePlayPurchase(req.user, req.body);
        return res.status(200).json(result);
    } catch (err) {
        console.error("GOOGLE PLAY PURCHASE VERIFICATION ERROR:", err);
        return res.status(400).json({
            success: false,
            message: err.message || "Unable to verify Google Play purchase."
        });
    }
};


// =====================================================
// GOOGLE PLAY PRODUCT CONFIGURATION
// =====================================================

exports.getGooglePlayConfig = async (req, res) => {
    try {
        if (req.user.role === "candidate") {
            const price = Number(process.env.GOOGLE_PLAY_CANDIDATE_PRICE_ZAR);
            return res.json({
                purchaseType: "candidate_verification",
                productId: process.env.GOOGLE_PLAY_CANDIDATE_PRODUCT_ID || null,
                amount: Number.isFinite(price) ? price : null,
                basePlanId: process.env.GOOGLE_PLAY_CANDIDATE_BASE_PLAN_ID || null,
                billingType: "prepaid"
            });
        }

        if (req.user.role === "employer") {
            const plans = await SubscriptionPlan.find({ isActive: true })
                .select("_id name price durationDays googlePlayProductId googlePlayBasePlanId billingType")
                .sort({ price: 1 });
            return res.json({ purchaseType: "employer_subscription", plans });
        }

        return res.status(403).json({ message: "Google Play product configuration is not available for this account." });
    } catch (err) {
        console.error("GOOGLE PLAY CONFIG ERROR:", err);
        return res.status(500).json({ message: err.message || "Unable to load Google Play products." });
    }
};


// =====================================================
// GOOGLE PLAY RTDN PUB/SUB PUSH ENDPOINT
// =====================================================

exports.googlePlayRtdn = async (req, res) => {
    try {
        const audience = process.env.GOOGLE_PLAY_PUBSUB_AUDIENCE;
        const expectedEmail = process.env.GOOGLE_PLAY_PUBSUB_SERVICE_ACCOUNT_EMAIL;
        const authorization = req.headers.authorization || "";
        const idToken = authorization.startsWith("Bearer ")
            ? authorization.slice(7)
            : "";

        if (!audience || !expectedEmail || !idToken) {
            return res.status(401).json({ message: "Unauthorised notification." });
        }

        const googlePlay = require("../services/googlePlayService");
        const tokenPayload = await googlePlay.verifyPubSubToken(idToken, audience);
        if (!tokenPayload || tokenPayload.email !== expectedEmail || tokenPayload.email_verified !== true) {
            return res.status(403).json({ message: "Invalid Pub/Sub identity." });
        }

        const encodedData = req.body?.message?.data;
        if (!encodedData) {
            return res.status(400).json({ message: "Pub/Sub message data is missing." });
        }

        const notification = JSON.parse(Buffer.from(encodedData, "base64").toString("utf8"));
        await paymentService.processGooglePlayNotification(notification);
        return res.status(200).json({ received: true });
    } catch (err) {
        console.error("GOOGLE PLAY RTDN ERROR:", err);
        return res.status(500).json({ message: "Notification processing failed." });
    }
};
