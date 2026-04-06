const express = require("express");
const router = express.Router();
const {
  getAllNotes,
  getNoteById,
  searchNotes,
  deleteNote,
} = require("../controllers/notesController");

// GET /api/notes/search?q=query - Search (must be before /:id)
router.get("/search", searchNotes);

// GET /api/notes - List all
router.get("/", getAllNotes);

// GET /api/notes/:id - Get one
router.get("/:id", getNoteById);

// DELETE /api/notes/:id - Delete
router.delete("/:id", deleteNote);

module.exports = router;
