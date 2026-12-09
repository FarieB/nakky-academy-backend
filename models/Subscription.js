const mongoose = require("mongoose");

const SubscriptionSchema = new mongoose.Schema({

    employer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    plan: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "SubscriptionPlan",
        required: true
    },

    payment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Payment"
    },

    amount: {
        type: Number,
        required: true
    },

    startDate: {
        type: Date
    },

    endDate: {
        type: Date
    },

    googlePlayProductId: {
        type: String,
        default: null
    },

    googlePlayBasePlanId: {
        type: String,
        default: null
    },

    googlePlayPurchaseToken: {
        type: String,
        default: null,
        select: false
    },

    autoRenewing: {
        type: Boolean,
        default: null
    },

    cancelledAt: {
        type: Date,
        default: null
    },

    status: {
        type: String,
        enum: [
            "pending",
            "active",
            "expired",
            "cancelled"
        ],
        default: "pending"
    }

},
{
    timestamps: true
});

module.exports = mongoose.model("Subscription", SubscriptionSchema);