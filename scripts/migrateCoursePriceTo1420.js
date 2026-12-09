require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Course = require("../models/Course");

const migrate = async () => {
    try {
        await connectDB();

        const result = await Course.updateMany(
            { price: { $ne: 1420 } },
            { $set: { price: 1420 } }
        );

        console.log("Course price migration completed.");
        console.log("Matched:", result.matchedCount);
        console.log("Updated:", result.modifiedCount);
        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error("Course price migration failed:", error);
        await mongoose.disconnect();
        process.exit(1);
    }
};

migrate();
