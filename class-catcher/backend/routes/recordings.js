const express = require("express");
const router = express.Router();
const upload = require("../middleware/upload");
const { processRecording } = require("../controllers/recordingController");

// POST /api/recordings/process - Upload & process audio
router.post("/process", upload.single("audio"), processRecording);

module.exports = router;
