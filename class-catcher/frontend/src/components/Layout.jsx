import { Link, useLocation } from "react-router-dom";
import { useMemo } from "react";
import { BookOpen, History, Mic } from "lucide-react";

const NAV_LINKS = [
  { to: "/", label: "Record", icon: Mic },
  { to: "/history", label: "History", icon: History },
];

// Generate floating particles data once
function generateParticles(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    size: Math.random() * 4 + 2,
    left: Math.random() * 100,
    top: Math.random() * 100,
    delay: Math.random() * 8,
    duration: Math.random() * 6 + 8,
  }));
}

export default function Layout({ children }) {
  const location = useLocation();
  const particles = useMemo(() => generateParticles(18), []);

  return (
    <div className="bg-gradient-main" style={{ minHeight: "100vh" }}>
      {/* Floating Particles */}
      {particles.map((p) => (
        <div
          key={p.id}
          className="particle"
          style={{
            width: p.size,
            height: p.size,
            left: `${p.left}%`,
            top: `${p.top}%`,
            animationName: "float",
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
            animationIterationCount: "infinite",
            animationTimingFunction: "ease-in-out",
            opacity: 0.15,
          }}
        />
      ))}

      {/* Navigation */}
      <nav className="bg-gradient-nav" style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        padding: "0 1.5rem",
      }}>
        <div style={{
          maxWidth: "1200px",
          margin: "0 auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          height: "64px",
        }}>
          {/* Logo */}
          <Link
            to="/"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              textDecoration: "none",
            }}
          >
            <div style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 4px 12px rgba(59,130,246,0.3)",
            }}>
              <BookOpen size={20} color="white" />
            </div>
            <span style={{
              fontSize: "1.25rem",
              fontWeight: 800,
              background: "linear-gradient(135deg, #60a5fa, #a78bfa)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              letterSpacing: "-0.02em",
            }}>
              Class Catcher
            </span>
          </Link>

          {/* Nav Links */}
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {NAV_LINKS.map(({ to, label, icon: Icon }) => {
              const isActive = location.pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    padding: "0.5rem 1rem",
                    borderRadius: 8,
                    fontSize: "0.9rem",
                    fontWeight: 500,
                    textDecoration: "none",
                    color: isActive ? "#60a5fa" : "#64748b",
                    background: isActive ? "rgba(59,130,246,0.1)" : "transparent",
                    border: `1px solid ${isActive ? "rgba(59,130,246,0.3)" : "transparent"}`,
                    transition: "all 0.2s",
                  }}
                >
                  <Icon size={16} />
                  {label}
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main style={{
        position: "relative",
        zIndex: 10,
        maxWidth: "1200px",
        margin: "0 auto",
        padding: "2rem 1.5rem",
      }}>
        {children}
      </main>
    </div>
  );
}
