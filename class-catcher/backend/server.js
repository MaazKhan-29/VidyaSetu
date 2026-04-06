require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const recordingsRoutes = require("./routes/recordings");
const notesRoutes = require("./routes/notes");

const app = express();
const PORT = process.env.PORT || 5002;

// Connect to MongoDB
connectDB();

// Middleware
app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Routes
app.use("/api/recordings", recordingsRoutes);
app.use("/api/notes", notesRoutes);

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "class-catcher-backend" });
});

// Error handler
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "File too large. Max 500MB." });
  }
  res.status(500).json({ error: err.message || "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`\n🎓 Class Catcher Backend running on http://localhost:${PORT}`);
  console.log(`   AI Service expected at: ${process.env.AI_SERVICE_URL || "http://localhost:8001"}\n`);
});
