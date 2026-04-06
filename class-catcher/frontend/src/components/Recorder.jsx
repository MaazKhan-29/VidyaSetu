import { useRef, useEffect, useCallback } from "react";
import { Mic, Square } from "lucide-react";

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function Waveform({ analyserNode }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(null);

  const draw = useCallback(() => {
    if (!canvasRef.current || !analyserNode) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const bufferLength = analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const render = () => {
      analyserNode.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barWidth = 3;
      const gap = 2;
      const bars = Math.floor(canvas.width / (barWidth + gap));
      const step = Math.floor(bufferLength / bars);

      for (let i = 0; i < bars; i++) {
        const val = dataArray[i * step] / 255;
        const barHeight = Math.max(4, val * canvas.height * 0.8);
        const x = i * (barWidth + gap);
        const y = (canvas.height - barHeight) / 2;

        const gradient = ctx.createLinearGradient(0, y + barHeight, 0, y);
        gradient.addColorStop(0, "#3b82f6");
        gradient.addColorStop(1, "#60a5fa");

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(render);
    };

    render();
  }, [analyserNode]);

  useEffect(() => {
    draw();
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [draw]);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={64}
      style={{ borderRadius: 8, opacity: 0.9 }}
    />
  );
}

export default function Recorder({
  status,
  duration,
  analyserNode,
  onStart,
  onStop,
}) {
  return (
    <div
      className="fade-in"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "1.5rem",
      }}
    >
      {/* Record / Stop Button */}
      <div style={{ position: "relative" }}>
        {status === "recording" && (
          <div
            className="pulse-ring"
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "50%",
            }}
          />
        )}
        <button
          className={`record-btn ${status === "recording" ? "recording" : "idle"}`}
          onClick={status === "recording" ? onStop : onStart}
          id="record-button"
        >
          {status === "recording" ? (
            <Square size={28} color="white" fill="white" />
          ) : (
            <Mic size={32} color="white" />
          )}
        </button>
      </div>

      {/* Timer */}
      {status === "recording" && (
        <div
          className="fade-in"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "0.75rem",
          }}
        >
          <span
            style={{
              fontFamily: "monospace",
              fontSize: "2rem",
              fontWeight: 700,
              color: "#f43f5e",
              letterSpacing: "0.05em",
            }}
          >
            {formatTime(duration)}
          </span>

          {/* Waveform */}
          {analyserNode && <Waveform analyserNode={analyserNode} />}

          <span style={{ fontSize: "0.8rem", color: "#64748b" }}>
            Recording in progress...
          </span>
        </div>
      )}

      {/* Label */}
      {status === "idle" && (
        <p style={{ color: "#64748b", fontSize: "0.9rem" }}>
          Tap to start recording your lecture
        </p>
      )}
    </div>
  );
}
