"""
VidyaSetu MultiGuru — AI Service
Real-time Speech-to-Text → Translation → Text-to-Speech pipeline
Models: Faster-Whisper (GPU) + NLLB-200 + Edge-TTS (multilingual neural voices)
"""

import os
import re
import base64
import tempfile
import logging
import asyncio
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from faster_whisper import WhisperModel
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
import edge_tts
from pydub import AudioSegment

# ─────────────────────────────────────────────
# Logging
# ─────────────────────────────────────────────
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("multiguru-ai")

# ─────────────────────────────────────────────
# Global model references (loaded once at startup)
# ─────────────────────────────────────────────
whisper_model = None
translation_model = None
tokenizer = None
models_ready = False
DEVICE = "cpu"  # Auto-detected at startup

# ─────────────────────────────────────────────
# NLLB language code mapping
# ─────────────────────────────────────────────
NLLB_LANG_CODES = {
    "hindi": "hin_Deva",
    "tamil": "tam_Taml",
    "telugu": "tel_Telu",
    "bengali": "ben_Beng",
    "marathi": "mar_Deva",
    "gujarati": "guj_Gujr",
    "kannada": "kan_Knda",
    "malayalam": "mal_Mlym",
    "punjabi": "pan_Guru",
    "urdu": "urd_Arab",
    "french": "fra_Latn",
    "spanish": "spa_Latn",
    "german": "deu_Latn",
}

# ─────────────────────────────────────────────
# Edge-TTS voice mapping (high-quality neural voices)
# ─────────────────────────────────────────────
EDGE_TTS_VOICES = {
    "hindi": "hi-IN-SwaraNeural",
    "tamil": "ta-IN-PallaviNeural",
    "telugu": "te-IN-ShrutiNeural",
    "bengali": "bn-IN-TanishaaNeural",
    "marathi": "mr-IN-AarohiNeural",
    "gujarati": "gu-IN-DhwaniNeural",
    "kannada": "kn-IN-SapnaNeural",
    "malayalam": "ml-IN-SobhanaNeural",
    "punjabi": "pa-IN-Neural",
    "urdu": "ur-IN-GulNeural",
    "french": "fr-FR-DeniseNeural",
    "spanish": "es-ES-ElviraNeural",
    "german": "de-DE-KatjaNeural",
}


def detect_device():
    """Auto-detect CUDA availability."""
    import torch
    if torch.cuda.is_available():
        gpu_name = torch.cuda.get_device_name(0)
        logger.info(f"🎮 CUDA available — using GPU: {gpu_name}")
        return "cuda"
    else:
        logger.warning("⚠️ CUDA not available — falling back to CPU (slower)")
        return "cpu"


def load_models():
    """Load Whisper and NLLB models into GPU/CPU memory once."""
    global whisper_model, translation_model, tokenizer, models_ready, DEVICE

    DEVICE = detect_device()
    compute_type = "float16" if DEVICE == "cuda" else "int8"

    # Optimization: Use 'medium' on GPU (fast), but fallback to 'base' on CPU to prevent massive 15-17s latency spikes.
    model_size = "medium" if DEVICE == "cuda" else "base"
    cpu_threads = max(1, os.cpu_count() - 1) if os.cpu_count() else 4

    logger.info(f"⏳ Loading Whisper model ({model_size}, {DEVICE}, {compute_type}, threads={cpu_threads})...")
    whisper_model = WhisperModel(model_size, device=DEVICE, compute_type=compute_type, cpu_threads=cpu_threads)
    logger.info("✅ Whisper loaded")

    logger.info("⏳ Loading NLLB-200 translation model...")
    model_name = "facebook/nllb-200-distilled-600M"
    tokenizer = AutoTokenizer.from_pretrained(model_name)
    translation_model = AutoModelForSeq2SeqLM.from_pretrained(
        model_name, use_safetensors=True
    ).to(DEVICE)
    logger.info("✅ NLLB-200 loaded")

    logger.info("✅ Edge-TTS ready (no model download needed — neural voices via API)")

    models_ready = True
    logger.info(f"🚀 All models ready on {DEVICE.upper()}!")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load models on startup, cleanup on shutdown."""
    load_models()
    yield
    logger.info("Shutting down AI service...")


# ─────────────────────────────────────────────
# FastAPI App
# ─────────────────────────────────────────────
app = FastAPI(
    title="VidyaSetu MultiGuru AI Service",
    description="Real-time speech translation pipeline",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─────────────────────────────────────────────
# Request / Response schemas
# ─────────────────────────────────────────────
class AudioInput(BaseModel):
    audio_base64: str
    source_language: str = "en"
    target_language: str = "hindi"
    vad_threshold: float = 0.35  # Voice detection sensitivity (0.1=very sensitive, 0.9=very strict)


class TranslationResult(BaseModel):
    original_text: str
    translated_text: str
    audio_base64: str


# ─────────────────────────────────────────────
# Helper: convert browser WebM/Opus → WAV
# ─────────────────────────────────────────────
def convert_to_wav(input_path: str, output_path: str):
    """Convert any audio format to 16kHz mono WAV using pydub (ffmpeg)."""
    try:
        audio = AudioSegment.from_file(input_path)
        audio = audio.set_frame_rate(16000).set_channels(1).set_sample_width(2)
        audio.export(output_path, format="wav")
    except Exception as e:
        logger.error(f"Audio conversion failed: {e}")
        raise HTTPException(status_code=400, detail=f"Audio conversion failed: {str(e)}")


# ─────────────────────────────────────────────
# Edge-TTS: Generate speech in target language
# ─────────────────────────────────────────────
async def generate_tts_audio(text: str, target_language: str, output_path: str):
    """Generate speech audio using Edge-TTS neural voices."""
    voice = EDGE_TTS_VOICES.get(target_language, "hi-IN-SwaraNeural")
    logger.info(f"🔊 Generating TTS with voice: {voice}")

    try:
        communicate = edge_tts.Communicate(text, voice)
        await communicate.save(output_path)
        logger.info(f"✅ TTS audio saved: {output_path}")
    except Exception as e:
        logger.error(f"Edge-TTS failed: {e}")
        raise HTTPException(status_code=500, detail=f"TTS generation failed: {str(e)}")


# ─────────────────────────────────────────────
# Whisper hallucination detection & quality filters
# ─────────────────────────────────────────────
# Common Whisper hallucination patterns when processing noise/silence
HALLUCINATION_PATTERNS = [
    r"^(thank you|thanks|bye|goodbye|see you|subscribe|like and subscribe)\.?$",
    r"^(you|he|she|it|the|a|an|is|was|are|were|ok|okay|please|yes|no)\.?$",
    r"^\W*$",  # Only punctuation/whitespace
    r"^(.{1,3})$",  # Very short (1-3 chars)
    r"(.+?)\1{2,}",  # Repeated phrase 3+ times (e.g., "the the the")
    r"^♪.*$",  # Music note (Whisper outputs this for music)
    r"^\[.*\]$",  # Bracketed text like [Music], [Applause]
    r"^\(.*\)$",  # Parenthesized text
]

def is_hallucination(text: str) -> bool:
    """Detect if Whisper output is likely a hallucination."""
    cleaned = text.strip().lower()

    # Empty or too short to be real speech
    if len(cleaned) < 4:
        return True

    # Check against known hallucination patterns
    for pattern in HALLUCINATION_PATTERNS:
        if re.match(pattern, cleaned, re.IGNORECASE):
            logger.info(f"🔇 Filtered hallucination: '{text}' (pattern: {pattern})")
            return True

    # Check for excessive repetition (word-level)
    words = cleaned.split()
    if len(words) >= 3:
        unique_words = set(words)
        # If 70%+ of words are the same word, it's repetitive hallucination
        if len(unique_words) <= max(1, len(words) * 0.3):
            logger.info(f"🔇 Filtered repetitive hallucination: '{text}'")
            return True

    return False


def filter_low_confidence_segments(segments_list: list, min_no_speech_threshold: float = 0.85) -> list:
    """
    Filter out Whisper segments with very high no-speech probability.
    Relaxed threshold (0.85) — only drop when Whisper is very confident there's no speech.
    avg_logprob filtering removed to avoid dropping valid but uncertain speech.
    """
    filtered = []
    for seg in segments_list:
        # Drop segments where Whisper is very confident there's no speech
        if hasattr(seg, 'no_speech_prob') and seg.no_speech_prob > min_no_speech_threshold:
            logger.info(f"🔇 Dropped no-speech segment (no_speech={seg.no_speech_prob:.2f}): '{seg.text}'")
            continue
        filtered.append(seg)
    return filtered


def clean_translation_text(text: str) -> str:
    """
    Post-process translation output to remove common NLLB artifacts.
    """
    if not text:
        return text
    # Remove common NLLB artifacts
    cleaned = text.strip()
    # Remove stray "done" tokens that NLLB sometimes appends
    cleaned = re.sub(r'\bdone\b', '', cleaned, flags=re.IGNORECASE).strip()
    # Remove repeated punctuation (e.g., "...,,,")
    cleaned = re.sub(r'([,\.!?;:]){2,}', r'\1', cleaned)
    # Remove leading/trailing punctuation artifacts
    cleaned = cleaned.strip(' ,;:')
    # Collapse multiple spaces
    cleaned = re.sub(r'\s{2,}', ' ', cleaned).strip()
    return cleaned if cleaned else text


# ─────────────────────────────────────────────
# Core pipeline: STT + Translation (sync, runs in thread pool)
# ─────────────────────────────────────────────
def stt_and_translate(audio_bytes: bytes, target_language: str, vad_threshold: float = 0.35) -> dict:
    """
    Steps 1-4: Decode → STT → Translate
    Returns dict with original_text, translated_text, and temp file paths.
    """
    temp_input = None
    temp_wav = None

    try:
        # 1. Save raw audio chunk to temp file
        with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as f:
            f.write(audio_bytes)
            temp_input = f.name

        # 2. Convert to WAV for Whisper
        temp_wav = temp_input + ".wav"
        convert_to_wav(temp_input, temp_wav)

        # 3. Speech → Text (Whisper) — VAD disabled for better accuracy with buffered chunks
        logger.info("🎤 Running Whisper STT (medium model, no VAD)...")
        segments, info = whisper_model.transcribe(
            temp_wav,
            beam_size=5,
            language="en",
            vad_filter=False,
        )

        # Collect segments and apply confidence filtering
        segments_list = list(segments)
        segments_list = filter_low_confidence_segments(segments_list)

        original_text = " ".join([seg.text for seg in segments_list]).strip()

        if not original_text:
            logger.warning("⚠️ No speech detected in chunk")
            return {"original_text": "", "translated_text": "", "temp_files": [temp_input, temp_wav]}

        # 3b. Hallucination detection — filter out Whisper's common noise artifacts
        if is_hallucination(original_text):
            logger.warning(f"⚠️ Hallucination filtered out: '{original_text}'")
            return {"original_text": "", "translated_text": "", "temp_files": [temp_input, temp_wav]}

        logger.info(f"📝 Recognized: {original_text}")

        # 4. Translate (NLLB-200)
        target_code = NLLB_LANG_CODES.get(target_language, "hin_Deva")
        logger.info(f"🌍 Translating to {target_language} ({target_code})...")

        inputs = tokenizer(original_text, return_tensors="pt", padding=True, truncation=True).to(DEVICE)
        translated_tokens = translation_model.generate(
            **inputs,
            forced_bos_token_id=tokenizer.convert_tokens_to_ids(target_code),
            max_new_tokens=256,
        )
        translated_text = tokenizer.decode(translated_tokens[0], skip_special_tokens=True)

        # Clean translation output (remove NLLB artifacts)
        translated_text = clean_translation_text(translated_text)
        logger.info(f"🌐 Translated: {translated_text}")

        return {
            "original_text": original_text,
            "translated_text": translated_text,
            "temp_files": [temp_input, temp_wav],
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"STT/Translation error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")


# ─────────────────────────────────────────────
# Full async pipeline: STT + Translate + TTS
# ─────────────────────────────────────────────
async def process_full_pipeline(audio_bytes: bytes, target_language: str, vad_threshold: float = 0.35) -> dict:
    """
    Full pipeline: STT (thread) → Translate (thread) → TTS (async Edge-TTS)
    """
    temp_output = None

    try:
        # Run STT + Translation in thread pool (GPU ops, avoid blocking event loop)
        result = await asyncio.to_thread(stt_and_translate, audio_bytes, target_language, vad_threshold)

        temp_files = result.get("temp_files", [])

        if not result["translated_text"]:
            # No speech detected — cleanup and return empty
            for path in temp_files:
                if path and os.path.exists(path):
                    try: os.unlink(path)
                    except OSError: pass
            return {"original_text": "", "translated_text": "", "audio_base64": ""}

        # 5. Text → Speech (Edge-TTS — async, multilingual)
        temp_output = tempfile.mktemp(suffix=".mp3")
        await generate_tts_audio(result["translated_text"], target_language, temp_output)

        # 6. Encode output audio to base64
        audio_out_b64 = ""
        if os.path.exists(temp_output) and os.path.getsize(temp_output) > 0:
            with open(temp_output, "rb") as f:
                audio_out_b64 = base64.b64encode(f.read()).decode("utf-8")
            logger.info(f"📦 TTS audio size: {len(audio_out_b64) // 1024}KB base64")
        else:
            logger.warning("⚠️ TTS produced empty audio file")

        return {
            "original_text": result["original_text"],
            "translated_text": result["translated_text"],
            "audio_base64": audio_out_b64,
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Pipeline error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")

    finally:
        # Cleanup all temp files
        all_temps = result.get("temp_files", []) if 'result' in dir() else []
        if temp_output:
            all_temps.append(temp_output)
        for path in all_temps:
            if path and os.path.exists(path):
                try: os.unlink(path)
                except OSError: pass


# ─────────────────────────────────────────────
# Endpoints
# ─────────────────────────────────────────────
@app.get("/health")
async def health_check():
    """Check if all models are loaded and ready."""
    return {
        "status": "ready" if models_ready else "loading",
        "models": {
            "whisper": whisper_model is not None,
            "nllb": translation_model is not None,
            "tts": "edge-tts (neural)",
        },
    }


@app.post("/process-audio", response_model=TranslationResult)
async def process_audio(data: AudioInput):
    """
    Process an audio chunk through the full pipeline:
    Speech-to-Text → Translation → Text-to-Speech
    """
    if not models_ready:
        raise HTTPException(status_code=503, detail="Models still loading, please wait...")

    # Decode base64 audio
    try:
        audio_bytes = base64.b64decode(data.audio_base64)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 audio data")

    if len(audio_bytes) < 100:
        return TranslationResult(original_text="", translated_text="", audio_base64="")

    # Run full async pipeline
    result = await process_full_pipeline(audio_bytes, data.target_language, data.vad_threshold)

    return TranslationResult(**result)


@app.get("/languages")
async def get_languages():
    """Return supported target languages."""
    return {
        "source": ["en"],
        "targets": list(NLLB_LANG_CODES.keys()),
    }


# ─────────────────────────────────────────────
# Run with: uvicorn main:app --host 0.0.0.0 --port 8000
# ─────────────────────────────────────────────