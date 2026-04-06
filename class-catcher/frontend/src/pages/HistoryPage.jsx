import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { BookOpen, Loader } from "lucide-react";
import NoteCard from "../components/NoteCard";
import NotesViewer from "../components/NotesViewer";
import ExportButton from "../components/ExportButton";
import SearchBar from "../components/SearchBar";
import { getNotes, getNoteById, searchNotes, deleteNote } from "../utils/api";

export default function HistoryPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [notes, setNotes] = useState([]);
  const [selectedNote, setSelectedNote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Fetch notes list
  const fetchNotes = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getNotes(1, 50);
      setNotes(data.notes || []);
    } catch (err) {
      console.error("Failed to fetch notes:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch single note when ID is present
  useEffect(() => {
    if (id) {
      setLoading(true);
      getNoteById(id)
        .then((note) => setSelectedNote(note))
        .catch((err) => {
          console.error("Failed to fetch note:", err);
          navigate("/history");
        })
        .finally(() => setLoading(false));
    } else {
      setSelectedNote(null);
      fetchNotes();
    }
  }, [id, fetchNotes, navigate]);

  // Search handler
  const handleSearch = useCallback(async (query) => {
    setSearchQuery(query);
    if (!query) {
      fetchNotes();
      return;
    }
    setLoading(true);
    try {
      const data = await searchNotes(query);
      setNotes(data.notes || []);
    } catch (err) {
      console.error("Search failed:", err);
    } finally {
      setLoading(false);
    }
  }, [fetchNotes]);

  // Delete handler
  const handleDelete = useCallback(
    async (noteId) => {
      try {
        await deleteNote(noteId);
        setNotes((prev) => prev.filter((n) => n._id !== noteId));
      } catch (err) {
        console.error("Delete failed:", err);
        alert("Failed to delete note.");
      }
    },
    []
  );

  // Single note view
  if (selectedNote) {
    return (
      <div className="fade-in" style={{ paddingTop: "1rem" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1.5rem",
          }}
        >
          <button
            className="btn-ghost"
            onClick={() => navigate("/history")}
          >
            ← Back to History
          </button>
          <ExportButton note={selectedNote} />
        </div>
        <NotesViewer note={selectedNote} />
      </div>
    );
  }

  // Notes list view
  return (
    <div className="fade-in" style={{ paddingTop: "1rem" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: "2rem",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div>
          <h1
            style={{
              fontSize: "1.75rem",
              fontWeight: 800,
              color: "#f1f5f9",
              marginBottom: "0.25rem",
            }}
          >
            📚 Note History
          </h1>
          <p style={{ color: "#64748b", fontSize: "0.9rem" }}>
            {notes.length} lecture{notes.length !== 1 ? "s" : ""} recorded
          </p>
        </div>
        <SearchBar onSearch={handleSearch} />
      </div>

      {/* Loading */}
      {loading && (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            padding: "3rem",
          }}
        >
          <Loader className="animate-spin" size={28} style={{ color: "#3b82f6" }} />
        </div>
      )}

      {/* Empty State */}
      {!loading && notes.length === 0 && (
        <div
          className="glass-card"
          style={{
            textAlign: "center",
            padding: "4rem 2rem",
          }}
        >
          <BookOpen
            size={48}
            style={{ color: "#334155", margin: "0 auto 1rem" }}
          />
          <h3 style={{ color: "#64748b", fontWeight: 600, marginBottom: "0.5rem" }}>
            {searchQuery ? "No results found" : "No notes yet"}
          </h3>
          <p style={{ color: "#475569", fontSize: "0.85rem" }}>
            {searchQuery
              ? "Try a different search term."
              : "Record your first lecture to get started!"}
          </p>
        </div>
      )}

      {/* Notes Grid */}
      {!loading && notes.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
            gap: "1rem",
          }}
        >
          {notes.map((note) => (
            <NoteCard key={note._id} note={note} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </div>
  );
}
