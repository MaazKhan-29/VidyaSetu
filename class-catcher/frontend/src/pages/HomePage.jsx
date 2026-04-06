import { Mic, BookOpen, Zap, Sparkles } from "lucide-react";
import Recorder from "../components/Recorder";
import ProcessingStatus from "../components/ProcessingStatus";
import NotesViewer from "../components/NotesViewer";
import ExportButton from "../components/ExportButton";
import { useRecorder } from "../hooks/useRecorder";
import { useProcessing } from "../hooks/useProcessing";

export default function HomePage() {
  const recorder = useRecorder();
  const processing = useProcessing();

  const handleStop = () => {
    recorder.stopRecording();
  };

  // Auto-process after recording stops
  const handleStart = () => {
    processing.reset();
    recorder.resetRecording();
    recorder.startRecording();
  };

  // Process once audioBlob is available
  const handleProcess = () => {
    if (recorder.audioBlob) {
      processing.processAudio(recorder.audioBlob, recorder.duration);
    }
  };

  const showRecorder =
    !processing.isProcessing && !processing.notes;
  const showProcessing =
    processing.isProcessing || (processing.currentStep >= 0 && !processing.notes);
  const showNotes = processing.notes && !processing.isProcessing;

  return (
    <div>
      {/* Hero Section */}
      {showRecorder && (
        <div
          className="fade-in"
          style={{
            textAlign: "center",
            paddingTop: "3rem",
            paddingBottom: "2rem",
          }}
        >
          {/* Badge */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.35rem 1rem",
              borderRadius: 999,
              background: "rgba(59,130,246,0.1)",
              border: "1px solid rgba(59,130,246,0.2)",
              marginBottom: "1.5rem",
              fontSize: "0.8rem",
              color: "#60a5fa",
              fontWeight: 500,
            }}
          >
            <Sparkles size={14} />
            AI-Powered Lecture Notes
          </div>

          <h1
            style={{
              fontSize: "clamp(2rem, 5vw, 3rem)",
              fontWeight: 900,
              lineHeight: 1.1,
              marginBottom: "1rem",
              letterSpacing: "-0.03em",
            }}
          >
            <span
              style={{
                background: "linear-gradient(135deg, #f1f5f9, #94a3b8)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Record Your Lecture,
            </span>
            <br />
            <span
              style={{
                background: "linear-gradient(135deg, #3b82f6, #8b5cf6, #ec4899)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Get Perfect Notes
            </span>
          </h1>

          <p
            style={{
              color: "#64748b",
              fontSize: "1.05rem",
              maxWidth: 520,
              margin: "0 auto 2.5rem",
              lineHeight: 1.7,
            }}
          >
            Class Catcher uses AI to transcribe, analyze, and generate
            beautifully structured notes from your lectures — automatically.
          </p>

          {/* Feature pills */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "0.75rem",
              marginBottom: "3rem",
              flexWrap: "wrap",
            }}
          >
            {[
              { icon: Mic, text: "Audio Capture" },
              { icon: BookOpen, text: "Smart Notes" },
              { icon: Zap, text: "Instant Analysis" },
            ].map(({ icon: Icon, text }) => (
              <div
                key={text}
                className="glass-card"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  padding: "0.5rem 1rem",
                  fontSize: "0.8rem",
                  color: "#94a3b8",
                  borderRadius: 10,
                }}
              >
                <Icon size={14} style={{ color: "#3b82f6" }} />
                {text}
              </div>
            ))}
          </div>

          {/* Recorder */}
          <Recorder
            status={recorder.status}
            duration={recorder.duration}
            analyserNode={recorder.analyserNode}
            onStart={handleStart}
            onStop={handleStop}
          />

          {/* Process Button (after recording) */}
          {recorder.status === "stopped" && recorder.audioBlob && (
            <div className="fade-in" style={{ marginTop: "1.5rem" }}>
              <button className="btn-primary" onClick={handleProcess}>
                <Sparkles size={16} />
                Generate Notes
              </button>
              <button
                className="btn-ghost"
                onClick={() => {
                  recorder.resetRecording();
                }}
                style={{ marginLeft: "0.75rem" }}
              >
                Re-record
              </button>
            </div>
          )}
        </div>
      )}

      {/* Processing */}
      {showProcessing && (
        <div style={{ paddingTop: "3rem" }}>
          <ProcessingStatus
            steps={processing.steps}
            currentStep={processing.currentStep}
            error={processing.error}
          />
          {processing.error && (
            <div style={{ textAlign: "center", marginTop: "1rem" }}>
              <button
                className="btn-ghost"
                onClick={() => {
                  processing.reset();
                  recorder.resetRecording();
                }}
              >
                Try Again
              </button>
            </div>
          )}
        </div>
      )}

      {/* Notes Result */}
      {showNotes && (
        <div style={{ paddingTop: "1rem" }}>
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
              onClick={() => {
                processing.reset();
                recorder.resetRecording();
              }}
            >
              ← New Recording
            </button>
            <ExportButton note={processing.notes} />
          </div>
          <NotesViewer note={processing.notes} />
        </div>
      )}
    </div>
  );
}
