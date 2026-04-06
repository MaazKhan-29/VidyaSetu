const Note = require("../models/Note");

/**
 * GET /api/notes
 * List all notes, sorted by newest first
 */
const getAllNotes = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const notes = await Note.find()
      .select("-transcript -formatted_markdown")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Note.countDocuments();

    res.json({
      notes,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching notes:", error.message);
    res.status(500).json({ error: "Failed to fetch notes" });
  }
};

/**
 * GET /api/notes/:id
 * Get single note with full content
 */
const getNoteById = async (req, res) => {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) {
      return res.status(404).json({ error: "Note not found" });
    }
    res.json(note);
  } catch (error) {
    console.error("Error fetching note:", error.message);
    res.status(500).json({ error: "Failed to fetch note" });
  }
};

/**
 * GET /api/notes/search?q=query
 * Search notes using text index
 */
const searchNotes = async (req, res) => {
  try {
    const query = req.query.q;
    if (!query) {
      return res.status(400).json({ error: "Search query required" });
    }

    const notes = await Note.find(
      { $text: { $search: query } },
      { score: { $meta: "textScore" } }
    )
      .select("-transcript")
      .sort({ score: { $meta: "textScore" } })
      .limit(20);

    res.json({ notes, query });
  } catch (error) {
    console.error("Search error:", error.message);
    res.status(500).json({ error: "Search failed" });
  }
};

/**
 * DELETE /api/notes/:id
 * Delete a note
 */
const deleteNote = async (req, res) => {
  try {
    const note = await Note.findByIdAndDelete(req.params.id);
    if (!note) {
      return res.status(404).json({ error: "Note not found" });
    }
    res.json({ success: true, message: "Note deleted" });
  } catch (error) {
    console.error("Delete error:", error.message);
    res.status(500).json({ error: "Failed to delete note" });
  }
};

module.exports = { getAllNotes, getNoteById, searchNotes, deleteNote };
