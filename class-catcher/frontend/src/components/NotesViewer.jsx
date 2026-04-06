import { useState } from "react";
import {
  Lightbulb,
  Calculator,
  Puzzle,
  HelpCircle,
  ClipboardList,
  Zap,
  GraduationCap,
  FileText,
} from "lucide-react";

// ==========================================
// Clean markdown-to-HTML converter
// Strips #, ##, **, * and renders as styled HTML
// ==========================================
function cleanAndRender(markdown) {
  if (!markdown) return "";

  let html = markdown;

  // --- Mermaid code blocks → styled diagram box ---
  html = html.replace(
    /```mermaid[\s\S]*?\n([\s\S]*?)```/g,
    (match, code) => {
      const lines = code.trim().split("\n");
      const nodes = [];

      for (const line of lines) {
        const trimmed = line.trim();
        if (/^(graph|flowchart|sequenceDiagram|classDiagram)\s/i.test(trimmed)) continue;
        if (!trimmed || trimmed.startsWith("%%")) continue;

        const labels = [];
        const bracketMatches = trimmed.match(/\[([^\]]+)\]|\(([^)]+)\)|{([^}]+)}/g);
        if (bracketMatches) {
          bracketMatches.forEach((m) => {
            const label = m.slice(1, -1).trim();
            if (label) labels.push(label);
          });
        }

        if (labels.length >= 2) {
          nodes.push({ from: labels[0], to: labels[1] });
        } else if (labels.length === 1) {
          nodes.push({ from: labels[0], to: null });
        }
      }

      if (nodes.length === 0) {
        return `<div class="diagram-box"><div class="diagram-label">📊 Diagram</div><pre class="diagram-code">${escapeHtml(code.trim())}</pre></div>`;
      }

      let flowHtml = '<div class="diagram-box"><div class="diagram-label">📊 Process Flow</div><div class="flow-container">';
      nodes.forEach((node, idx) => {
        flowHtml += `<div class="flow-node flow-node-from">${escapeHtml(node.from)}</div>`;
        if (node.to) {
          flowHtml += '<div class="flow-arrow">▼</div>';
          if (idx === nodes.length - 1 || (nodes[idx + 1] && nodes[idx + 1].from !== node.to)) {
            flowHtml += `<div class="flow-node flow-node-to">${escapeHtml(node.to)}</div>`;
          }
        }
      });
      flowHtml += '</div></div>';
      return flowHtml;
    }
  );

  // --- Other code blocks ---
  html = html.replace(
    /```[\w]*\n([\s\S]*?)```/g,
    '<pre class="code-block">$1</pre>'
  );

  // --- Tables ---
  html = html.replace(
    /((?:\|.*\|\n)+)/g,
    (match) => {
      const rows = match.trim().split("\n");
      const parsedRows = [];
      for (const row of rows) {
        if (/^\|[\s\-:|]+\|$/.test(row.trim())) continue; // skip separator
        const cells = row.split("|").filter((c, i, a) => i > 0 && i < a.length - 1).map(c => c.trim());
        if (cells.length > 0) parsedRows.push(cells);
      }
      if (parsedRows.length === 0) return match;

      let tableHtml = '<div class="table-wrapper"><table class="notes-table"><thead><tr>';
      parsedRows[0].forEach(cell => {
        tableHtml += `<th>${escapeHtml(cell)}</th>`;
      });
      tableHtml += '</tr></thead><tbody>';
      for (let r = 1; r < parsedRows.length; r++) {
        tableHtml += '<tr>';
        parsedRows[r].forEach(cell => {
          tableHtml += `<td>${escapeHtml(cell)}</td>`;
        });
        tableHtml += '</tr>';
      }
      tableHtml += '</tbody></table></div>';
      return tableHtml;
    }
  );

  // --- Headings → styled divs (remove # symbols) ---
  // Process longest match first to avoid conflicts
  html = html.replace(/^####\s*(.+)$/gm, '<div class="heading-h4">$1</div>');
  html = html.replace(/^###\s*(.+)$/gm, '<div class="heading-h3">$1</div>');
  html = html.replace(/^##\s*(.+)$/gm, '<div class="heading-h2"><span class="h2-bar"></span>$1</div>');
  html = html.replace(/^#\s*(.+)$/gm, '<div class="heading-h1">$1</div>');
  // Catch any remaining # at line start (no space)
  html = html.replace(/^#([^\s<].*)$/gm, '<div class="heading-h1">$1</div>');

  // --- Bold and Italic → styled spans (remove ** and * symbols) ---
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<span class="text-bold-italic">$1</span>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<span class="text-bold">$1</span>');
  html = html.replace(/\*([^\s*][^*]*?)\*/g, '<span class="text-italic">$1</span>');

  // --- Inline code ---
  html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');

  // --- Blockquotes ---
  html = html.replace(/^>\s*(.+)$/gm, '<div class="blockquote">$1</div>');

  // --- Horizontal rules ---
  html = html.replace(/^(-{3,}|\*{3,}|_{3,})$/gm, '<hr class="divider" />');

  // --- Bullet lists (use - only, not * which conflicts with bold) ---
  html = html.replace(/^[-+]\s+(.+)$/gm, '<div class="bullet-item"><span class="bullet-dot">•</span><span>$1</span></div>');

  // --- Numbered lists ---
  html = html.replace(/^(\d+)\.\s+(.+)$/gm, '<div class="numbered-item"><span class="number-badge">$1</span><span>$2</span></div>');

  // --- Final cleanup: strip any remaining # or ** that leaked through ---
  html = html.replace(/\*\*/g, '');
  html = html.replace(/^#{1,6}\s*/gm, '');

  // --- Paragraphs (convert double newlines) ---
  html = html.replace(/\n\n/g, '</p><p class="para">');
  html = html.replace(/\n/g, '<br />');
  html = `<p class="para">${html}</p>`;

  // --- Cleanup empty paragraphs ---
  html = html.replace(/<p class="para">\s*<\/p>/g, '');

  return html;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ==========================================
// Tab config
// ==========================================
const TABS = [
  { id: "full", label: "Full Notes", icon: FileText, color: "#3b82f6", gradient: "linear-gradient(135deg, #3b82f6, #2563eb)" },
  { id: "concepts", label: "Concepts", icon: Lightbulb, color: "#f59e0b", gradient: "linear-gradient(135deg, #f59e0b, #d97706)" },
  { id: "formulas", label: "Formulas", icon: Calculator, color: "#8b5cf6", gradient: "linear-gradient(135deg, #8b5cf6, #7c3aed)" },
  { id: "problems", label: "Problems", icon: Puzzle, color: "#ec4899", gradient: "linear-gradient(135deg, #ec4899, #db2777)" },
  { id: "qa", label: "Q&A", icon: HelpCircle, color: "#14b8a6", gradient: "linear-gradient(135deg, #14b8a6, #0d9488)" },
  { id: "homework", label: "Homework", icon: ClipboardList, color: "#f43f5e", gradient: "linear-gradient(135deg, #f43f5e, #e11d48)" },
  { id: "revision", label: "Revision", icon: Zap, color: "#10b981", gradient: "linear-gradient(135deg, #10b981, #059669)" },
];

// ==========================================
// Section Panel for individual tabs
// ==========================================
function SectionPanel({ icon: Icon, title, items, color, gradient }) {
  if (!items || items.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "3rem 1rem" }}>
        <Icon size={40} style={{ color: "#334155", marginBottom: "0.75rem" }} />
        <p style={{ color: "#475569", fontSize: "0.9rem" }}>
          No {title.toLowerCase()} found in this lecture.
        </p>
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.25rem", paddingBottom: "1rem", borderBottom: `2px solid ${color}20` }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: gradient, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 4px 16px ${color}30` }}>
          <Icon size={20} color="white" />
        </div>
        <div>
          <h3 style={{ fontSize: "1.15rem", fontWeight: 700, color: "#f1f5f9", margin: 0 }}>{title}</h3>
          <p style={{ fontSize: "0.75rem", color: "#64748b", margin: 0 }}>{items.length} item{items.length !== 1 ? "s" : ""} found</p>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        {items.map((item, i) => (
          <div
            key={i}
            style={{
              display: "flex", gap: "0.85rem", padding: "0.85rem 1rem",
              borderRadius: 12, background: "rgba(255,255,255,0.02)",
              border: "1px solid rgba(255,255,255,0.04)",
              transition: "all 0.25s ease",
            }}
          >
            <div style={{ minWidth: 28, height: 28, borderRadius: 8, background: `${color}15`, color: color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.75rem", fontWeight: 700, flexShrink: 0 }}>
              {i + 1}
            </div>
            <p style={{ color: "#cbd5e1", lineHeight: 1.75, fontSize: "0.9rem", margin: 0, flex: 1 }}>{item}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ==========================================
// Main NotesViewer Component
// ==========================================
export default function NotesViewer({ note }) {
  const [activeTab, setActiveTab] = useState("full");
  const sections = note.sections || {};

  const renderTabContent = () => {
    const tab = TABS.find((t) => t.id === activeTab);
    if (!tab) return null;

    if (activeTab === "full") {
      const renderedHtml = cleanAndRender(note.formatted_markdown || "");
      return (
        <div
          className="notes-rendered"
          dangerouslySetInnerHTML={{ __html: renderedHtml }}
        />
      );
    }

    const SECTION_META = {
      concepts: { title: "Key Concepts" },
      formulas: { title: "Formulas & Equations" },
      problems: { title: "Solved Problems" },
      qa: { title: "Questions & Answers" },
      homework: { title: "Homework & Assignments" },
      revision: { title: "Quick Revision Points" },
    };

    const meta = SECTION_META[activeTab] || { title: tab.label };
    return (
      <SectionPanel
        icon={tab.icon}
        title={meta.title}
        items={sections[activeTab]}
        color={tab.color}
        gradient={tab.gradient}
      />
    );
  };

  const totalItems = Object.values(sections).reduce((sum, arr) => sum + (arr?.length || 0), 0);

  return (
    <div className="fade-in">
      {/* Topic Header */}
      <div
        className="glass-card"
        style={{
          padding: "1.5rem 2rem", marginBottom: "1.25rem",
          background: "linear-gradient(135deg, rgba(59,130,246,0.06), rgba(139,92,246,0.04))",
          borderColor: "rgba(59,130,246,0.15)",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem" }}>
          <div style={{ width: 48, height: 48, borderRadius: 14, background: "linear-gradient(135deg, #3b82f6, #8b5cf6)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 20px rgba(59,130,246,0.3)", flexShrink: 0 }}>
            <GraduationCap size={24} color="white" />
          </div>
          <div style={{ flex: 1 }}>
            <h2 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#f1f5f9", margin: 0, lineHeight: 1.3 }}>
              {note.topic || "Lecture Notes"}
            </h2>
            <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
              {note.analysis?.subject && (
                <span style={{ padding: "0.2rem 0.6rem", borderRadius: 6, background: "rgba(59,130,246,0.12)", color: "#60a5fa", fontSize: "0.72rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  {note.analysis.subject}
                </span>
              )}
              {note.analysis?.type && (
                <span style={{ padding: "0.2rem 0.6rem", borderRadius: 6, background: "rgba(139,92,246,0.12)", color: "#a78bfa", fontSize: "0.72rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  {note.analysis.type}
                </span>
              )}
              {totalItems > 0 && (
                <span style={{ padding: "0.2rem 0.6rem", borderRadius: 6, background: "rgba(16,185,129,0.12)", color: "#34d399", fontSize: "0.72rem", fontWeight: 600 }}>
                  {totalItems} items extracted
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "0.35rem", marginBottom: "1rem", overflowX: "auto", paddingBottom: "0.5rem" }}>
        {TABS.map(({ id, label, icon: Icon, color, gradient }) => {
          if (id !== "full" && (!sections[id] || sections[id].length === 0)) return null;
          const isActive = activeTab === id;
          const count = id !== "full" ? sections[id]?.length || 0 : null;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              style={{
                display: "flex", alignItems: "center", gap: "0.4rem",
                padding: "0.55rem 1rem", borderRadius: 10, fontSize: "0.82rem",
                fontWeight: isActive ? 600 : 500,
                color: isActive ? "white" : "#64748b",
                background: isActive ? gradient : "transparent",
                border: `1px solid ${isActive ? "transparent" : "rgba(255,255,255,0.06)"}`,
                cursor: "pointer", transition: "all 0.25s", whiteSpace: "nowrap",
                boxShadow: isActive ? `0 4px 12px ${color}30` : "none",
              }}
            >
              <Icon size={14} />
              {label}
              {count !== null && (
                <span style={{ fontSize: "0.65rem", fontWeight: 700, background: isActive ? "rgba(255,255,255,0.2)" : `${color}15`, color: isActive ? "white" : color, padding: "0.1rem 0.4rem", borderRadius: 6, minWidth: 18, textAlign: "center" }}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="glass-card" style={{ padding: "1.75rem 2rem", minHeight: 200 }}>
        {renderTabContent()}
      </div>
    </div>
  );
}
