const mongoose = require("mongoose");
mongoose.set('bufferCommands', false); // Fail fast when offline

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/killswitch", {
            serverSelectionTimeoutMS: 2000
        });

        console.log("✅ MongoDB Connected");
    } catch (err) {
        console.log("⚠️ MongoDB not connected — using memory/fallback mode (failing fast)");
    }
};

module.exports = connectDB;