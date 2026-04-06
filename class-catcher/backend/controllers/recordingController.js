const axios = require("axios");
const FormData = require("form-data");
const fs = require("fs");
const Note = require("../models/Note");

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8001";

/**
 * POST /api/recordings/process
 * Upload audio file and process through AI pipeline
 */
const processRecording = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No audio file uploaded" });
    }

    const filePath = req.file.path;
    const duration = parseFloat(req.body.duration) || 0;

    console.log(
      `Processing recording: ${req.file.originalname} (${(req.file.size / 1024 / 1024).toFixed(1)} MB, ${duration}s)`
    );

    // Send to AI service
    const form = new FormData();
    form.append("file", fs.createReadStream(filePath), {
      filename: req.file.originalname || "recording.webm",
      contentType: req.file.mimetype || "audio/webm",
    });

    const aiResponse = await axios.post(
      `${AI_SERVICE_URL}/api/process`,
      form,
      {
        headers: {
          ...form.getHeaders(),
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        timeout: 600000, // 10 minute timeout for long lectures
      }
    );

    const noteData = aiResponse.data;

    // Save to MongoDB
    const note = new Note({
      title: noteData.topic || "Untitled Lecture",
      topic: noteData.topic || "",
      sections: noteData.sections || {},
      formatted_markdown: noteData.formatted_markdown || "",
      transcript: noteData.transcript || "",
      analysis: noteData.analysis || {},
      audio_filename: req.file.filename,
      duration: duration,
    });

    const savedNote = await note.save();
    console.log(`Note saved: ${savedNote._id} - ${savedNote.title}`);

    // Cleanup uploaded file
    try {
      fs.unlinkSync(filePath);
    } catch (e) {
      console.warn("Could not delete temp file:", e.message);
    }

    res.json({
      success: true,
      note: savedNote,
    });
  } catch (error) {
    console.error("Processing error:", error.message);

    // Cleanup on error
    if (req.file && req.file.path) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (e) { }
    }

    if (error.response) {
      return res.status(error.response.status).json({
        error:
          error.response.data?.detail ||
          "AI service processing failed",
      });
    }

    res.status(500).json({
      error: error.message || "Internal server error",
    });
  }
};

module.exports = { processRecording };
