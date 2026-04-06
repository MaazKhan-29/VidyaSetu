import { Link } from "react-router-dom";
import { Clock, BookOpen, Trash2 } from "lucide-react";

function timeAgo(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const diff = Math.floor((now - date) / 1000);

  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function NoteCard({ note, onDelete }) {
  const sectionCount = Object.values(note.sections || {}).reduce(
    (sum, arr) => sum + (arr?.length || 0),
    0
  );

  return (
    <div className="glass-card" style={{ padding: "1.25rem", position: "relative" }}>
      {/* Delete Button */}
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (confirm("Delete this note?")) onDelete(note._id);
        }}
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          background: "none",
          border: "none",
          cursor: "pointer",
          color: "#475569",
          padding: 4,
          borderRadius: 6,
          display: "flex",
          transition: "color 0.2s",
        }}
        onMouseEnter={(e) => (e.target.style.color = "#f43f5e")}
        onMouseLeave={(e) => (e.target.style.color = "#475569")}
      >
        <Trash2 size={14} />
      </button>

      <Link
        to={`/history/${note._id}`}
        style={{ textDecoration: "none", color: "inherit", display: "block" }}
      >
        {/* Subject Badge */}
        {note.analysis?.subject && (
          <span
            style={{
              display: "inline-block",
              padding: "0.15rem 0.5rem",
              borderRadius: 6,
              background: "rgba(59,130,246,0.12)",
              color: "#60a5fa",
              fontSize: "0.7rem",
              fontWeight: 600,
              marginBottom: "0.5rem",
              letterSpacing: "0.03em",
              textTransform: "uppercase",
            }}
          >
            {note.analysis.subject}
          </span>
        )}

        {/* Title */}
        <h3
          style={{
            fontSize: "1rem",
            fontWeight: 700,
            color: "#f1f5f9",
            marginBottom: "0.5rem",
            lineHeight: 1.3,
            paddingRight: "1.5rem",
          }}
        >
          {note.title || note.topic || "Untitled Lecture"}
        </h3>

        {/* Meta Info */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "1rem",
            fontSize: "0.75rem",
            color: "#475569",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <Clock size={12} />
            {timeAgo(note.createdAt)}
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <BookOpen size={12} />
            {sectionCount} items
          </span>
          {note.duration > 0 && (
            <span>
              {Math.floor(note.duration / 60)}:{(note.duration % 60)
                .toString()
                .padStart(2, "0")}
            </span>
          )}
        </div>
      </Link>
    </div>
  );
}
