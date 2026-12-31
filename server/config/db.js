const mongoose = require("mongoose");
mongoose.set("bufferCommands", false); // Fail fast when offline

const connectDB = async () => {
  try {
    await mongoose.connect(
      process.env.MONGO_URI || "mongodb://127.0.0.1:27017/killswitch",
      {
        serverSelectionTimeoutMS: 2000,
      }
    );

    console.log("✅ MongoDB Connected");
  } catch (err) {
    console.warn(
      "⚠️ MongoDB not connected — database endpoints will return 503 until MongoDB is running."
    );
  }
};

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = connectDB;
module.exports.isDbConnected = isDbConnected;
