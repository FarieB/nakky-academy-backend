const mongoose = require("mongoose");

const SubscriptionPlanSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
    },

    price: {
      type: Number,
      required: true,
    },

    durationDays: {
      type: Number,
      required: true,
    },

    planType: {
      type: String,
      enum: ["employer"],
      default: "employer",
      required: true,
    },

    // Google Play Console product mapping.
    googlePlayProductId: {
      type: String,
      trim: true,
      default: "",
    },

    googlePlayBasePlanId: {
      type: String,
      trim: true,
      default: "",
    },

    // subscription = auto-renewing plan; one_time = prepaid duration such as 120 days.
    billingType: {
      type: String,
      enum: ["subscription", "one_time"],
      default: "subscription",
    },

    candidateContactLimit: {
      type: Number,
      default: -1,
    },

    candidateSearchLimit: {
      type: Number,
      default: -1,
    },

    features: [
      {
        type: String,
      },
    ],

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.SubscriptionPlan ||
  mongoose.model("SubscriptionPlan", SubscriptionPlanSchema);