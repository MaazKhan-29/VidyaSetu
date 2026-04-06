import { useState, useCallback } from "react";
import { processRecording } from "../utils/api";

const STEPS = [
  { id: "uploading", label: "Uploading audio", icon: "☁️" },
  { id: "converting", label: "Converting format", icon: "🔄" },
  { id: "chunking", label: "Splitting audio", icon: "✂️" },
  { id: "transcribing", label: "Transcribing", icon: "📝" },
  { id: "analyzing", label: "Analyzing content", icon: "🔍" },
  { id: "generating", label: "Generating notes", icon: "📘" },
  { id: "beautifying", label: "Beautifying output", icon: "✨" },
  { id: "enhancing", label: "Enhancing notes", icon: "🧠" },
  { id: "done", label: "Done!", icon: "✅" },
];

export function useProcessing() {
  const [currentStep, setCurrentStep] = useState(-1);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [notes, setNotes] = useState(null);
  const [error, setError] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const processAudio = useCallback(async (audioBlob, duration) => {
    setIsProcessing(true);
    setError(null);
    setNotes(null);
    setCurrentStep(0);

    try {
      // Step 0: Uploading
      setCurrentStep(0);

      const result = await processRecording(audioBlob, duration, (progress) => {
        setUploadProgress(progress);
        if (progress >= 100) {
          // Simulate remaining steps since backend doesn't stream progress
          simulateSteps();
        }
      });

      // Jump to done
      setCurrentStep(STEPS.length - 1);
      setNotes(result.note);
    } catch (err) {
      console.error("Processing error:", err);
      setError(
        err.response?.data?.error ||
          err.message ||
          "Processing failed. Please try again."
      );
    } finally {
      setIsProcessing(false);
    }
  }, []);

  // Simulate step progression (since backend processes synchronously)
  const simulateSteps = () => {
    const delays = [500, 2000, 3000, 8000, 4000, 5000, 3000, 12000];
    let elapsed = 0;
    delays.forEach((delay, i) => {
      elapsed += delay;
      setTimeout(() => {
        setCurrentStep((prev) => Math.max(prev, i + 1));
      }, elapsed);
    });
  };

  const reset = useCallback(() => {
    setCurrentStep(-1);
    setUploadProgress(0);
    setNotes(null);
    setError(null);
    setIsProcessing(false);
  }, []);

  return {
    steps: STEPS,
    currentStep,
    uploadProgress,
    notes,
    error,
    isProcessing,
    processAudio,
    reset,
  };
}
