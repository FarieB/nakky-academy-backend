const CandidateProfile = require("../models/CandidateProfile");
const Payment = require("../models/Payment");
const Subscription = require("../models/Subscription");
const SubscriptionPlan = require("../models/SubscriptionPlan");
const Enrollment = require("../models/Enrollment");
const Course = require("../models/Course");
const { activateSubscription } = require("./subscriptionService");


// =====================================================
// NAKKY ACADEMY BANKING DETAILS
// =====================================================

const BANKING_DETAILS = {
    accountName: "Nakky Academy (Pty) Ltd",
    bankName: "FNB",
    accountNumber: "63148927510",
    branchCode: "210835",
    accountType: "Gold Business Account"
};


// =====================================================
// GENERATE UNIQUE EFT PAYMENT REFERENCE
// =====================================================

const generatePaymentReference = async (prefix) => {

    let paymentReference;
    let exists = true;

    while (exists) {

        const timestamp = Date.now();

        const randomNumber = Math.floor(
            1000 + Math.random() * 9000
        );

        paymentReference =
            `NKKY-${prefix}-${timestamp}-${randomNumber}`;

        const existingPayment =
            await Payment.findOne({
                paymentReference
            });

        exists = !!existingPayment;
    }

    return paymentReference;
};


// =====================================================
// CREATE EMPLOYER EFT SUBSCRIPTION PAYMENT
// =====================================================

const createSubscriptionPayment = async (user, planId) => {

    const plan =
        await SubscriptionPlan.findById(planId);

    if (!plan) {
        throw new Error(
            "Subscription plan not found."
        );
    }

    if (!plan.isActive) {
        throw new Error(
            "This subscription plan is currently unavailable."
        );
    }

    if (plan.planType !== "employer") {
        throw new Error(
            "Invalid employer subscription plan."
        );
    }


    // ==========================================
    // CHECK ACTIVE SUBSCRIPTION
    // ==========================================

    const activeSubscription =
        await Subscription.findOne({

            employer: user._id,

            status: "active",

            endDate: {
                $gte: new Date()
            }

        }).populate("plan");


    if (activeSubscription) {

        throw new Error(
            `You already have an active ${activeSubscription.plan.name} subscription until ${activeSubscription.endDate.toDateString()}.`
        );

    }


    // ==========================================
    // CHECK EXISTING PENDING PAYMENT FOR THIS PLAN
    // ==========================================

    const existingPendingSubscription =
        await Subscription.findOne({

            employer: user._id,

            plan: plan._id,

            status: "pending"

        });


    if (existingPendingSubscription) {

        const existingPayment =
            await Payment.findOne({

                referenceId:
                    existingPendingSubscription._id,

                type: "subscription",

                status: "pending"

            });


        if (existingPayment) {

            return {

                message:
                    "You already have a pending EFT payment for this subscription.",

                subscription: {
                    _id:
                        existingPendingSubscription._id,

                    status:
                        existingPendingSubscription.status
                },

                plan: {
                    _id: plan._id,
                    name: plan.name,
                    price: plan.price,
                    durationDays: plan.durationDays
                },

                payment: {
                    _id: existingPayment._id,
                    amount: existingPayment.amount,
                    paymentReference:
                        existingPayment.paymentReference,
                    status: existingPayment.status
                },

                bankingDetails:
                    BANKING_DETAILS

            };

        }

    }


    // ==========================================
    // CREATE SUBSCRIPTION
    // ==========================================

    const subscription =
        await Subscription.create({

            employer: user._id,

            plan: plan._id,

            amount: plan.price,

            status: "pending"

        });


    // ==========================================
    // GENERATE PAYMENT REFERENCE
    // ==========================================

    const paymentReference =
        await generatePaymentReference("EMP");


    // ==========================================
    // CREATE PAYMENT
    // ==========================================

    const payment =
        await Payment.create({

            user: user._id,

            type: "subscription",

            referenceId:
                subscription._id,

            amount:
                plan.price,

            paymentMethod:
                "eft",

            paymentReference,

            status:
                "pending"

        });


    // ==========================================
    // LINK PAYMENT
    // ==========================================

    subscription.payment =
        payment._id;

    await subscription.save();


    return {

        message:
            "Your subscription request has been created. Please make an EFT using the payment reference exactly as shown.",

        subscription: {
            _id: subscription._id,
            status: subscription.status
        },

        plan: {
            _id: plan._id,
            name: plan.name,
            price: plan.price,
            durationDays: plan.durationDays
        },

        payment: {
            _id: payment._id,
            amount: payment.amount,
            paymentReference:
                payment.paymentReference,
            status: payment.status
        },

        bankingDetails:
            BANKING_DETAILS

    };

};


// =====================================================
// CREATE CANDIDATE VERIFICATION EFT PAYMENT
// =====================================================

const createVerificationPayment = async (user) => {

    // ==========================================
    // FIND CANDIDATE PROFILE
    // ==========================================

    const profile =
        await CandidateProfile.findOne({

            user: user._id

        });


    if (!profile) {

        throw new Error(
            "Candidate profile not found."
        );

    }


   // ==========================================
    // CHECK CURRENT VERIFICATION / SUBSCRIPTION
    // ==========================================

    const now = new Date();

    const subscriptionIsActive =
        user.subscriptionStatus === "active" &&
        user.subscriptionExpiry &&
        new Date(user.subscriptionExpiry) > now;

    // ==========================================
    // CANDIDATE ALREADY HAS AN ACTIVE YEAR
    // ==========================================

    if (
        profile.profileVerified &&
        subscriptionIsActive
    ) {

        throw new Error(
            `Your verification and marketplace subscription are active until ${new Date(
                user.subscriptionExpiry
            ).toDateString()}.`
        );

    }


    // ==========================================
    // CANDIDATE VERIFICATION FEE
    // ==========================================

    const verificationFee = 200;


    // ==========================================
    // CHECK EXISTING PENDING PAYMENT
    // ==========================================

    let existingPayment =
        await Payment.findOne({

            user: user._id,

            type: "verification",

            referenceId: profile._id,

            status: "pending"

        });


    // ==========================================
    // EXISTING PAYMENT FOUND
    // ==========================================

    if (existingPayment) {

        console.log(
            "EXISTING VERIFICATION PAYMENT FOUND:",
            existingPayment._id
        );


        // ======================================
        // FIX OLD PAYMENT WITHOUT REFERENCE
        // ======================================

        if (
            !existingPayment.paymentReference ||
            existingPayment.paymentReference.trim() === ""
        ) {

            console.log(
                "GENERATING MISSING PAYMENT REFERENCE"
            );


            existingPayment.paymentReference =
                await generatePaymentReference("CAN");

        }


        // ======================================
        // UPDATE OLD INCORRECT AMOUNT
        // ======================================

        if (
            existingPayment.amount !== verificationFee
        ) {

            console.log(
                `UPDATING VERIFICATION AMOUNT FROM R${existingPayment.amount} TO R${verificationFee}`
            );

            existingPayment.amount =
                verificationFee;

        }


        // ======================================
        // ENSURE EFT PAYMENT METHOD
        // ======================================

        if (
            existingPayment.paymentMethod !== "eft"
        ) {

            existingPayment.paymentMethod =
                "eft";

        }


        // ======================================
        // ENSURE PROOF STATUS EXISTS
        // ======================================

        if (!existingPayment.proofStatus) {

            existingPayment.proofStatus =
                "not_submitted";

        }


        await existingPayment.save();


        return {

            message:
                "You already have a pending candidate verification payment. Please use the EFT details below.",


            profile: {

                _id:
                    profile._id

            },


            payment: {

                _id:
                    existingPayment._id,

                amount:
                    existingPayment.amount,

                paymentReference:
                    existingPayment.paymentReference,

                status:
                    existingPayment.status,

                proofStatus:
                    existingPayment.proofStatus

            },


            bankingDetails:
                BANKING_DETAILS

        };

    }


    // ==========================================
    // GENERATE NEW EFT REFERENCE
    // ==========================================

    const paymentReference =
        await generatePaymentReference("CAN");


    // ==========================================
    // CREATE NEW PAYMENT
    // ==========================================

    const payment =
        await Payment.create({

            user:
                user._id,

            type:
                "verification",

            referenceId:
                profile._id,

            amount:
                verificationFee,

            paymentMethod:
                "eft",

            paymentReference:
                paymentReference,

            status:
                "pending",

            proofStatus:
                "not_submitted"

        });


    console.log(
        "NEW VERIFICATION PAYMENT CREATED:",
        payment
    );


    // ==========================================
    // RETURN COMPLETE EFT DETAILS
    // ==========================================

    return {

        message:
            "Your candidate verification payment request has been created.",


        profile: {

            _id:
                profile._id

        },


        payment: {

            _id:
                payment._id,

            amount:
                payment.amount,

            paymentReference:
                payment.paymentReference,

            status:
                payment.status,

            proofStatus:
                payment.proofStatus

        },


        bankingDetails:
            BANKING_DETAILS

    };

};


// =====================================================
// CREATE STUDENT COURSE EFT PAYMENT
// =====================================================

const createCoursePayment = async (
    user,
    courseId
) => {

    // ==========================================
    // FIND COURSE
    // ==========================================

    const course =
        await Course.findById(courseId);


    if (!course) {

        throw new Error(
            "Course not found."
        );

    }


    // ==========================================
    // CHECK IF COURSE IS PUBLISHED
    // ==========================================

    if (!course.published) {

        throw new Error(
            "This course is not currently available."
        );

    }


    // ==========================================
    // CHECK EXISTING ENROLLMENT
    // ==========================================

    let enrollment =
        await Enrollment.findOne({

            student: user._id,

            course: course._id

        });


    // ==========================================
    // ALREADY PAID
    // ==========================================

    if (
        enrollment &&
        enrollment.paymentStatus === "paid"
    ) {

        throw new Error(
            "You are already enrolled in this course."
        );

    }


    // ==========================================
    // CREATE ENROLLMENT IF IT DOESN'T EXIST
    // ==========================================

    if (!enrollment) {

        enrollment =
            await Enrollment.create({

                student:
                    user._id,

                course:
                    course._id,

                paymentStatus:
                    "pending",

                coursePrice:
                    course.price

            });

    }


    // ==========================================
    // CHECK EXISTING PENDING PAYMENT
    // ==========================================

    const existingPayment =
        await Payment.findOne({

            user:
                user._id,

            type:
                "course",

            referenceId:
                enrollment._id,

            status:
                "pending"

        });


    if (existingPayment) {

        return {

            message:
                "You already have a pending payment for this course.",

            course: {
                _id:
                    course._id,

                title:
                    course.title,

                price:
                    course.price
            },

            enrollment: {
                _id:
                    enrollment._id,

                paymentStatus:
                    enrollment.paymentStatus
            },

            payment: {
                _id:
                    existingPayment._id,

                amount:
                    existingPayment.amount,

                paymentReference:
                    existingPayment.paymentReference,

                status:
                    existingPayment.status,

                proofOfPayment:
                    existingPayment.proofOfPayment,

                proofSubmittedAt:
                    existingPayment.proofSubmittedAt,

                proofStatus:
                    existingPayment.proofStatus
            },

            bankingDetails:
                BANKING_DETAILS

        };

    }


    // ==========================================
    // GENERATE PAYMENT REFERENCE
    // ==========================================

    const paymentReference =
        await generatePaymentReference("STU");


    // ==========================================
    // CREATE COURSE PAYMENT
    // ==========================================

    const payment =
        await Payment.create({

            user:
                user._id,

            type:
                "course",

            referenceId:
                enrollment._id,

            amount:
                course.price,

            paymentMethod:
                "eft",

            paymentReference,

            status:
                "pending",

            proofStatus:
                "not_submitted"

        });


    // ==========================================
    // LINK PAYMENT TO ENROLLMENT
    // ==========================================

    enrollment.paymentReference =
        payment._id;

    await enrollment.save();


    return {

        message:
            "Your course enrollment payment request has been created.",

        course: {
            _id:
                course._id,

            title:
                course.title,

            price:
                course.price
        },

        enrollment: {
            _id:
                enrollment._id,

            paymentStatus:
                enrollment.paymentStatus
        },

        payment: {
            _id:
                payment._id,

            amount:
                payment.amount,

            paymentReference:
                payment.paymentReference,

            status:
                payment.status,

            proofOfPayment:
                payment.proofOfPayment,

            proofSubmittedAt:
                payment.proofSubmittedAt,

            proofStatus:
                payment.proofStatus
        },

        bankingDetails:
            BANKING_DETAILS

    };

};


// =====================================================
// APPROVE EFT PAYMENT
// ADMIN ONLY
// =====================================================

const approvePayment = async (
    paymentId,
    adminId,
    adminNotes = ""
) => {

    const payment =
        await Payment.findById(paymentId);


    if (!payment) {

        throw new Error(
            "Payment not found."
        );

    }


    if (payment.status === "paid") {

        throw new Error(
            "This payment has already been approved."
        );

    }


    // ==========================================
    // UPDATE PAYMENT
    // ==========================================

    payment.status = "paid";

    payment.paymentDate =
        new Date();

    payment.verifiedBy =
        adminId;

    payment.verifiedAt =
        new Date();

    payment.adminNotes =
        adminNotes;

    payment.proofStatus =
        "approved";

    await payment.save();


    // ==========================================
// EMPLOYER SUBSCRIPTION
// ==========================================

if (payment.type === "subscription") {

    const subscription =
        await Subscription.findById(
            payment.referenceId
        );

    if (!subscription) {
        throw new Error(
            "Subscription not found."
        );
    }

    // Activate the subscription and synchronize
    // the employer's User subscription fields.
    await activateSubscription(
        subscription.employer,
        subscription._id
    );

}


  // ==========================================
// CANDIDATE VERIFICATION + 1-YEAR MARKETPLACE
// SUBSCRIPTION
// ==========================================

if (payment.type === "verification") {

    const profile =
        await CandidateProfile.findById(
            payment.referenceId
        );

    if (!profile) {

        throw new Error(
            "Candidate profile not found."
        );

    }

    // ==========================================
    // FIND CANDIDATE USER
    // ==========================================

    const candidate =
        await require("../models/user").findById(
            payment.user
        );

    if (!candidate) {

        throw new Error(
            "Candidate user account not found."
        );

    }

    // ==========================================
    // ACTIVATE CANDIDATE PROFILE
    // ==========================================

    profile.profileVerified = true;

    await profile.save();

    // ==========================================
    // ACTIVATE VERIFICATION STATUS
    // ==========================================

    candidate.isVerified = true;

    candidate.verificationStatus =
        "verified";

    candidate.verifiedBadge = true;

    candidate.hasPaidVerificationFee =
        true;

    candidate.verificationSubmittedAt =
        candidate.verificationSubmittedAt ||
        new Date();

    // ==========================================
    // ACTIVATE 1-YEAR MARKETPLACE SUBSCRIPTION
    // ==========================================

    const today = new Date();

    const expiry = new Date(today);

    expiry.setFullYear(
        expiry.getFullYear() + 1
    );

    candidate.subscriptionStatus =
        "active";

    candidate.subscriptionExpiry =
        expiry;

    // ==========================================
    // CANDIDATE VERIFICATION PAYMENT APPROVED
    // ==========================================

    await candidate.save();

    console.log(
        "CANDIDATE VERIFICATION + MARKETPLACE SUBSCRIPTION ACTIVATED:",
        {
            candidateId: candidate._id,
            paymentId: payment._id,
            subscriptionExpiry: expiry
        }
    );
}


    // ==========================================
    // COURSE PAYMENT
    // ==========================================

    if (payment.type === "course") {

        const enrollment =
            await Enrollment.findById(
                payment.referenceId
            );


        if (!enrollment) {

            throw new Error(
                "Course enrollment not found."
            );

        }


        enrollment.paymentStatus =
            "paid";

        enrollment.paymentDate =
            new Date();

        await enrollment.save();

    }


    return payment;

};


// =====================================================
// REJECT EFT PAYMENT
// =====================================================

const rejectPayment = async (
    paymentId,
    adminId,
    adminNotes = ""
) => {

    const payment =
        await Payment.findById(paymentId);


    if (!payment) {

        throw new Error(
            "Payment not found."
        );

    }


    payment.status =
        "failed";

    payment.verifiedBy =
        adminId;

    payment.verifiedAt =
        new Date();

    payment.adminNotes =
        adminNotes;

    payment.proofStatus =
        "rejected";

    await payment.save();


    return payment;

};

// =====================================================
// GET EXISTING STUDENT COURSE PAYMENT
// =====================================================

const getCoursePayment = async (
    user,
    courseId
) => {

    // ==========================================
    // FIND COURSE
    // ==========================================

    const course =
        await Course.findById(courseId);

    if (!course) {
        throw new Error(
            "Course not found."
        );
    }


    // ==========================================
    // FIND STUDENT ENROLLMENT
    // ==========================================

    const enrollment =
        await Enrollment.findOne({
            student: user._id,
            course: course._id
        });


    // ==========================================
    // NO PAYMENT / ENROLLMENT YET
    // ==========================================

    if (!enrollment) {

        return {
            exists: false,

            course: {
                _id: course._id,
                title: course.title,
                price: course.price,
                googlePlayProductId: course.googlePlayProductId || null
            },

            enrollment: null,

            payment: null,

            bankingDetails: BANKING_DETAILS
        };

    }


    // ==========================================
    // FIND PAYMENT
    // ==========================================

    let payment = null;

    if (enrollment.paymentReference) {

        payment =
            await Payment.findById(
                enrollment.paymentReference
            );

    }


    // ==========================================
    // FALLBACK:
    // FIND PAYMENT THROUGH ENROLLMENT
    // ==========================================

    if (!payment) {

        payment =
            await Payment.findOne({
                user: user._id,
                type: "course",
                referenceId: enrollment._id
            }).sort({
                createdAt: -1
            });

    }


    // ==========================================
    // RETURN
    // ==========================================

    return {

        exists: !!payment,

        course: {
            _id: course._id,
            title: course.title,
            price: course.price,
            googlePlayProductId: course.googlePlayProductId || null
        },

        enrollment: {
            _id: enrollment._id,
            paymentStatus:
                enrollment.paymentStatus,
            paymentDate:
                enrollment.paymentDate || null
        },

        payment: payment
            ? {
                _id: payment._id,
                amount: payment.amount,
                paymentReference:
                    payment.paymentReference,
                status: payment.status,
                paymentMethod:
                    payment.paymentMethod,
                proofOfPayment:
                    payment.proofOfPayment,
                proofSubmittedAt:
                    payment.proofSubmittedAt,
                proofStatus:
                    payment.proofStatus,
                adminNotes:
                    payment.adminNotes || "",
                paymentDate:
                    payment.paymentDate || null
            }
            : null,

        bankingDetails:
            BANKING_DETAILS
    };

};




// =====================================================
// VERIFY AND APPLY GOOGLE PLAY PURCHASE
// The purchase token is always verified with Google.
// Never trust a client-supplied amount or success flag.
// =====================================================

const crypto = require("crypto");
const googlePlay = require("./googlePlayService");
const User = require("../models/user");

const createGooglePlayPaymentReference = (purchaseToken) =>
    "GP-" + crypto.createHash("sha256").update(purchaseToken).digest("hex");

const verifyGooglePlayPurchase = async (user, payload = {}) => {
    const { purchaseToken, productId, purchaseType, courseId, planId } = payload;

    if (!purchaseToken || !productId || !purchaseType) {
        throw new Error("Purchase token, product ID and purchase type are required.");
    }

    if (!["course", "employer_subscription", "candidate_verification"].includes(purchaseType)) {
        throw new Error("Unsupported Google Play purchase type.");
    }

    // A token can only be applied once in Nakky Academy.
    const tokenReference = createGooglePlayPaymentReference(purchaseToken);
    const alreadyRecorded = await Payment.findOne({
        paymentReference: tokenReference,
        status: "paid"
    });

    if (alreadyRecorded) {
        if (alreadyRecorded.user.toString() !== user._id.toString()) {
            throw new Error("This Google Play purchase has already been linked to another account.");
        }

        const expectedPaymentType = purchaseType === "course"
            ? "course"
            : purchaseType === "candidate_verification" ? "verification" : "subscription";
        if (alreadyRecorded.type !== expectedPaymentType ||
            alreadyRecorded.googlePlayProductId !== productId) {
            throw new Error("This Google Play purchase has already been used for a different Nakky Academy product.");
        }

        // Idempotently repair an entitlement if the original request was interrupted
        // after the payment record was written.
        if (purchaseType === "course") {
            const enrollment = await Enrollment.findById(alreadyRecorded.referenceId);
            if (!enrollment || enrollment.student.toString() !== user._id.toString() ||
                enrollment.course.toString() !== String(courseId)) {
                throw new Error("This purchase is already linked to another course.");
            }
            enrollment.paymentStatus = "paid";
            enrollment.paymentDate = alreadyRecorded.paymentDate || new Date();
            enrollment.paymentReference = alreadyRecorded._id;
            await enrollment.save();
        } else if (purchaseType === "employer_subscription") {
            const subscription = await Subscription.findById(alreadyRecorded.referenceId);
            if (!subscription || subscription.employer.toString() !== user._id.toString() ||
                subscription.plan.toString() !== String(planId)) {
                throw new Error("This purchase is already linked to another subscription plan.");
            }
            if (subscription.status !== "active") {
                await activateSubscription(user._id, subscription._id);
            }
            if (alreadyRecorded.googlePlayExpiryDate) {
                subscription.endDate = alreadyRecorded.googlePlayExpiryDate;
                await subscription.save();
                await User.findByIdAndUpdate(user._id, {
                    subscriptionStatus: "active",
                    subscriptionExpiry: alreadyRecorded.googlePlayExpiryDate,
                    currentSubscription: subscription._id
                });
            }
        } else {
            const profile = await CandidateProfile.findOne({ user: user._id });
            if (!profile || profile._id.toString() !== alreadyRecorded.referenceId.toString()) {
                throw new Error("This purchase is already linked to another candidate profile.");
            }
            profile.profileVerified = true;
            await profile.save();
            if (alreadyRecorded.googlePlayExpiryDate) {
                await User.findByIdAndUpdate(user._id, {
                    isVerified: true,
                    verificationStatus: "verified",
                    verifiedBadge: true,
                    hasPaidVerificationFee: true,
                    subscriptionStatus: "active",
                    subscriptionExpiry: alreadyRecorded.googlePlayExpiryDate
                });
            }
        }

        return { success: true, alreadyProcessed: true, paymentId: alreadyRecorded._id };
    }

    let referenceId;
    let amount;
    let relatedSubscription = null;
    let relatedEnrollment = null;
    let expiryDate = null;
    let autoRenewing = null;
    let basePlanId = null;
    let productPurchase = null;
    let subscriptionPurchase = null;

    if (purchaseType === "course") {
        if (user.role !== "student") throw new Error("Only student accounts can purchase courses.");
        if (!courseId) throw new Error("Course ID is required.");
        const course = await Course.findById(courseId);
        if (!course || !course.published) throw new Error("Course is unavailable.");
        if (!course.googlePlayProductId || course.googlePlayProductId !== productId) {
            throw new Error("Google Play product does not match this course.");
        }

        relatedEnrollment = await Enrollment.findOne({ student: user._id, course: course._id });
        if (relatedEnrollment && relatedEnrollment.paymentStatus === "paid") {
            throw new Error("You already have access to this course.");
        }
        if (!relatedEnrollment) {
            relatedEnrollment = await Enrollment.create({
                student: user._id,
                course: course._id,
                paymentStatus: "pending",
                coursePrice: course.price
            });
        }

        productPurchase = await googlePlay.getProductPurchase(productId, purchaseToken);
        if (Number(productPurchase.purchaseState) !== 0) {
            throw new Error("Google Play has not confirmed this course purchase.");
        }
        referenceId = relatedEnrollment._id;
        amount = course.price;
    }

    if (purchaseType === "employer_subscription") {
        if (user.role !== "employer" || !planId) throw new Error("A valid employer subscription plan is required.");
        const plan = await SubscriptionPlan.findById(planId);
        if (!plan || !plan.isActive || plan.planType !== "employer") {
            throw new Error("Employer subscription plan is unavailable.");
        }
        if (plan.googlePlayProductId !== productId) {
            throw new Error("Google Play product does not match this subscription plan.");
        }

        if (plan.billingType === "one_time") {
            productPurchase = await googlePlay.getProductPurchase(productId, purchaseToken);
            if (Number(productPurchase.purchaseState) !== 0) {
                throw new Error("Google Play has not confirmed this subscription purchase.");
            }
        } else {
            if (!plan.googlePlayBasePlanId) {
                throw new Error("Configure the Google Play base plan ID for this employer subscription.");
            }
            subscriptionPurchase = await googlePlay.getSubscriptionPurchase(purchaseToken);
            const lineItem = (subscriptionPurchase.lineItems || []).find(item =>
                item.productId === productId &&
                item.offerDetails?.basePlanId === plan.googlePlayBasePlanId
            );
            if (!lineItem) throw new Error("Google Play subscription does not match the selected plan.");
            if (!lineItem.autoRenewingPlan) {
                throw new Error("This employer plan must be configured as an auto-renewing Google Play subscription.");
            }
            expiryDate = lineItem.expiryTime ? new Date(lineItem.expiryTime) : null;
            if (!expiryDate || expiryDate <= new Date()) {
                throw new Error("Google Play subscription is not currently active.");
            }
            const state = subscriptionPurchase.subscriptionState || "";
            if (!["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD"].includes(state)) {
                throw new Error("Google Play subscription is not active.");
            }
            autoRenewing = Boolean(lineItem.autoRenewingPlan);
            basePlanId = lineItem.offerDetails?.basePlanId || null;
        }

        const existingActive = await Subscription.findOne({
            employer: user._id,
            status: "active",
            endDate: { $gte: new Date() }
        });
        if (existingActive) throw new Error("You already have an active employer subscription.");

        relatedSubscription = await Subscription.create({
            employer: user._id,
            plan: plan._id,
            amount: plan.price,
            status: "pending",
            googlePlayProductId: productId,
            googlePlayBasePlanId: basePlanId
        });
        referenceId = relatedSubscription._id;
        amount = plan.price;
    }

    if (purchaseType === "candidate_verification") {
        if (user.role !== "candidate") throw new Error("Only candidate accounts can purchase verification.");
        const configuredProductId = process.env.GOOGLE_PLAY_CANDIDATE_PRODUCT_ID;
        if (!configuredProductId || configuredProductId !== productId) {
            throw new Error("Candidate verification product is not configured or does not match.");
        }
        const configuredPrice = Number(process.env.GOOGLE_PLAY_CANDIDATE_PRICE_ZAR);
        if (!Number.isFinite(configuredPrice) || configuredPrice <= 0) {
            throw new Error("GOOGLE_PLAY_CANDIDATE_PRICE_ZAR must be configured before candidate purchases can be verified.");
        }

        const profile = await CandidateProfile.findOne({ user: user._id });
        if (!profile) throw new Error("Candidate profile not found.");

        subscriptionPurchase = await googlePlay.getSubscriptionPurchase(purchaseToken);
        const expectedCandidateBasePlanId = process.env.GOOGLE_PLAY_CANDIDATE_BASE_PLAN_ID;
        const lineItem = (subscriptionPurchase.lineItems || []).find(item =>
            item.productId === productId &&
            (!expectedCandidateBasePlanId || item.offerDetails?.basePlanId === expectedCandidateBasePlanId)
        );
        if (!lineItem) throw new Error("Google Play subscription does not match candidate verification.");
        if (!lineItem.prepaidPlan) {
            throw new Error("Candidate verification must use a prepaid one-year Google Play plan with no automatic renewal.");
        }
        expiryDate = lineItem.expiryTime ? new Date(lineItem.expiryTime) : null;
        if (!expiryDate || expiryDate <= new Date() ||
            !["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD"].includes(subscriptionPurchase.subscriptionState || "")) {
            throw new Error("Candidate verification purchase is not active.");
        }
        autoRenewing = Boolean(lineItem.autoRenewingPlan);
        basePlanId = lineItem.offerDetails?.basePlanId || null;
        referenceId = profile._id;
        amount = configuredPrice;
    }

    // The mobile app calls finishTransaction after this server-side
    // verification succeeds. The Play Billing client acknowledges the
    // purchase and consumes only the employer 120-day consumable.

    const payment = await Payment.create({
        user: user._id,
        type: purchaseType === "course" ? "course" : purchaseType === "candidate_verification" ? "verification" : "subscription",
        referenceId,
        amount,
        currency: "ZAR",
        status: "paid",
        paymentMethod: "google_play",
        paymentReference: tokenReference,
        transactionReference: productPurchase?.orderId || subscriptionPurchase?.latestOrderId || null,
        paymentDate: new Date(),
        googlePlayProductId: productId,
        googlePlayBasePlanId: basePlanId,
        googlePlayPurchaseToken: purchaseToken,
        googlePlayOrderId: productPurchase?.orderId || subscriptionPurchase?.latestOrderId || null,
        googlePlayPurchaseState: purchaseType === "course" || (purchaseType === "employer_subscription" && productPurchase)
            ? "PURCHASED"
            : subscriptionPurchase?.subscriptionState || "ACTIVE",
        googlePlayExpiryDate: expiryDate,
        googlePlayAutoRenewing: autoRenewing
    });

    if (purchaseType === "course") {
        relatedEnrollment.paymentReference = payment._id;
        relatedEnrollment.paymentStatus = "paid";
        relatedEnrollment.paymentDate = new Date();
        await relatedEnrollment.save();
    }

    if (purchaseType === "employer_subscription") {
        relatedSubscription.payment = payment._id;
        relatedSubscription.googlePlayPurchaseToken = purchaseToken;
        await relatedSubscription.save();
        await activateSubscription(user._id, relatedSubscription._id);
        if (expiryDate) {
            relatedSubscription.endDate = expiryDate;
            relatedSubscription.autoRenewing = autoRenewing;
            await relatedSubscription.save();
            await User.findByIdAndUpdate(user._id, {
                subscriptionExpiry: expiryDate,
                subscriptionStatus: "active",
                currentSubscription: relatedSubscription._id
            });
        }
    }

    if (purchaseType === "candidate_verification") {
        const profile = await CandidateProfile.findById(referenceId);
        profile.profileVerified = true;
        await profile.save();
        await User.findByIdAndUpdate(user._id, {
            isVerified: true,
            verificationStatus: "verified",
            verifiedBadge: true,
            hasPaidVerificationFee: true,
            subscriptionStatus: "active",
            subscriptionExpiry: expiryDate
        });
    }

    return {
        success: true,
        paymentId: payment._id,
        paymentStatus: payment.status,
        purchaseType,
        expiryDate,
        autoRenewing
    };
};



// =====================================================
// GOOGLE PLAY REAL-TIME DEVELOPER NOTIFICATIONS
// Always fetch the current purchase state from Google;
// Pub/Sub notification contents are only a trigger.
 // =====================================================

const processGooglePlayNotification = async (notification) => {
    const subscriptionNotice = notification?.subscriptionNotification;
    const productNotice = notification?.oneTimeProductNotification;

    if (subscriptionNotice?.purchaseToken) {
        const purchaseToken = subscriptionNotice.purchaseToken;
        const purchase = await googlePlay.getSubscriptionPurchase(purchaseToken);
        const lineItem = (purchase.lineItems || [])[0];
        const expiry = lineItem?.expiryTime ? new Date(lineItem.expiryTime) : null;
        const state = purchase.subscriptionState || "";
        const accessIsValid = !!expiry && expiry > new Date() && [
            "SUBSCRIPTION_STATE_ACTIVE",
            "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
            "SUBSCRIPTION_STATE_CANCELED"
        ].includes(state);

        const subscription = await Subscription.findOne({
            googlePlayPurchaseToken: purchaseToken
        }).select("+googlePlayPurchaseToken");

        if (subscription) {
            subscription.endDate = expiry || subscription.endDate;
            subscription.autoRenewing = Boolean(lineItem?.autoRenewingPlan);
            subscription.status = accessIsValid ? "active" :
                state === "SUBSCRIPTION_STATE_EXPIRED" ? "expired" : "cancelled";
            await subscription.save();

            await User.findByIdAndUpdate(subscription.employer, {
                subscriptionStatus: accessIsValid ? "active" : "inactive",
                subscriptionExpiry: expiry || subscription.endDate,
                currentSubscription: accessIsValid ? subscription._id : null
            });
        }

        const payment = await Payment.findOne({
            googlePlayPurchaseToken: purchaseToken,
            type: "verification"
        }).select("+googlePlayPurchaseToken");

        if (payment) {
            const candidate = await User.findById(payment.user);
            if (candidate) {
                await User.findByIdAndUpdate(candidate._id, {
                    subscriptionStatus: accessIsValid ? "active" : "inactive",
                    subscriptionExpiry: expiry || candidate.subscriptionExpiry
                });
            }
            payment.googlePlayExpiryDate = expiry || payment.googlePlayExpiryDate;
            payment.googlePlayPurchaseState = state;
            payment.googlePlayAutoRenewing = Boolean(lineItem?.autoRenewingPlan);
            await payment.save();
        }

        return { processed: true, notificationType: "subscription", state };
    }

    const voidedNotice = notification?.voidedPurchaseNotification;
    if (voidedNotice?.purchaseToken) {
        const payment = await Payment.findOne({
            googlePlayPurchaseToken: voidedNotice.purchaseToken
        }).select("+googlePlayPurchaseToken");

        if (!payment) {
            return { processed: false, reason: "Voided purchase token not found." };
        }

        payment.status = "refunded";
        payment.refundedAt = new Date();
        payment.refundReason = "Google Play voided purchase notification";
        await payment.save();

        if (payment.type === "course") {
            await Enrollment.findByIdAndUpdate(payment.referenceId, {
                paymentStatus: "failed"
            });
        } else if (payment.type === "subscription") {
            const subscription = await Subscription.findById(payment.referenceId);
            if (subscription) {
                subscription.status = "cancelled";
                await subscription.save();
                await User.findByIdAndUpdate(subscription.employer, {
                    subscriptionStatus: "inactive",
                    currentSubscription: null
                });
            }
        } else if (payment.type === "verification") {
            await User.findByIdAndUpdate(payment.user, {
                subscriptionStatus: "inactive"
            });
        }

        return { processed: true, notificationType: "voided_purchase" };
    }

    if (productNotice?.purchaseToken) {
        const purchaseToken = productNotice.purchaseToken;
        const payment = await Payment.findOne({
            googlePlayPurchaseToken: purchaseToken
        }).select("+googlePlayPurchaseToken");

        if (!payment) return { processed: false, reason: "Purchase token not found." };

        // Google sends notificationType 2 when a one-time product is cancelled.
        if (Number(productNotice.notificationType) === 2) {
            payment.status = "refunded";
            payment.refundedAt = new Date();
            payment.refundReason = "Google Play one-time product cancellation";
            await payment.save();

            if (payment.type === "course") {
                await Enrollment.findByIdAndUpdate(payment.referenceId, {
                    paymentStatus: "failed"
                });
            } else if (payment.type === "subscription") {
                const subscription = await Subscription.findById(payment.referenceId);
                if (subscription) {
                    subscription.status = "cancelled";
                    await subscription.save();
                    await User.findByIdAndUpdate(subscription.employer, {
                        subscriptionStatus: "inactive",
                        currentSubscription: null
                    });
                }
            }
        }

        return { processed: true, notificationType: "one_time_product" };
    }

    return { processed: false, reason: "Notification type is not handled." };
};

module.exports = {

    createSubscriptionPayment,

    createVerificationPayment,

    createCoursePayment,

    getCoursePayment,

    approvePayment,

    rejectPayment,
    verifyGooglePlayPurchase,
    processGooglePlayNotification

};