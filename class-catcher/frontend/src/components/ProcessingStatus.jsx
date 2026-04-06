import { CheckCircle, Loader, Circle } from "lucide-react";

export default function ProcessingStatus({ steps, currentStep, error }) {
  return (
    <div
      className="glass-card fade-in"
      style={{ padding: "2rem", maxWidth: 480, margin: "0 auto" }}
    >
      <h3
        style={{
          fontSize: "1.1rem",
          fontWeight: 700,
          color: "#f1f5f9",
          marginBottom: "1.5rem",
          textAlign: "center",
        }}
      >
        Processing your lecture...
      </h3>

      {/* Progress bar */}
      <div
        style={{
          width: "100%",
          height: 4,
          borderRadius: 4,
          background: "rgba(255,255,255,0.06)",
          marginBottom: "1.5rem",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            borderRadius: 4,
            background: "linear-gradient(90deg, #3b82f6, #8b5cf6)",
            width: `${Math.max(5, ((currentStep + 1) / steps.length) * 100)}%`,
            transition: "width 0.6s cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </div>

      {/* Step list */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        {steps.map((step, i) => {
          const isDone = i < currentStep;
          const isActive = i === currentStep;
          const isPending = i > currentStep;

          return (
            <div
              key={step.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.75rem",
                padding: "0.5rem 0.75rem",
                borderRadius: 8,
                background: isActive
                  ? "rgba(59,130,246,0.08)"
                  : "transparent",
                transition: "all 0.3s",
              }}
            >
              {/* Icon */}
              {isDone ? (
                <CheckCircle
                  size={18}
                  style={{ color: "#10b981", flexShrink: 0 }}
                />
              ) : isActive ? (
                <Loader
                  size={18}
                  className="animate-spin"
                  style={{ color: "#3b82f6", flexShrink: 0 }}
                />
              ) : (
                <Circle
                  size={18}
                  style={{ color: "#334155", flexShrink: 0 }}
                />
              )}

              {/* Emoji */}
              <span style={{ fontSize: "1.1rem" }}>{step.icon}</span>

              {/* Label */}
              <span
                style={{
                  fontSize: "0.9rem",
                  fontWeight: isActive ? 600 : 400,
                  color: isDone
                    ? "#10b981"
                    : isActive
                    ? "#e2e8f0"
                    : "#475569",
                }}
              >
                {step.label}
              </span>

              {/* Active shimmer */}
              {isActive && (
                <div
                  className="shimmer"
                  style={{
                    marginLeft: "auto",
                    width: 48,
                    height: 4,
                    borderRadius: 4,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Error */}
      {error && (
        <div
          style={{
            marginTop: "1rem",
            padding: "0.75rem 1rem",
            background: "rgba(244,63,94,0.1)",
            border: "1px solid rgba(244,63,94,0.3)",
            borderRadius: 8,
            color: "#fda4af",
            fontSize: "0.85rem",
          }}
        >
          ⚠️ {error}
        </div>
      )}
    </div>
  );
}
