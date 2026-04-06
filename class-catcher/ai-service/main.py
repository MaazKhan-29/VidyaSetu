import os
import uuid
import shutil
import logging
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from models.schemas import FinalNotes, ProcessingStatus
from services.audio_processing import split_audio, convert_to_wav, cleanup_chunks
from services.transcription import transcribe_chunks, transcribe_audio
from services.llm_service import (
    analyze_lecture, generate_notes, beautify_notes,
    enhance_notes, parse_sections, extract_topic
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Class Catcher AI Service",
    description="AI-powered lecture transcription and note generation",
    version="1.0.0"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Temp directory for uploads
TEMP_DIR = os.path.join(os.path.dirname(__file__), "temp")
os.makedirs(TEMP_DIR, exist_ok=True)


@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "ok", "service": "class-catcher-ai"}


@app.post("/api/transcribe")
async def transcribe_only(file: UploadFile = File(...)):
    """Transcribe audio file without generating notes."""
    file_path = None
    try:
        # Save uploaded file
        file_id = str(uuid.uuid4())[:8]
        file_ext = file.filename.split(".")[-1] if "." in file.filename else "webm"
        file_path = os.path.join(TEMP_DIR, f"{file_id}.{file_ext}")
        
        with open(file_path, "wb") as f:
            content = await file.read()
            f.write(content)
        
        logger.info(f"Saved upload: {file_path} ({len(content)} bytes)")
        
        # Convert to WAV
        wav_path = convert_to_wav(file_path)
        
        # Transcribe
        transcript = transcribe_audio(wav_path)
        
        return {"transcript": transcript}
    
    except Exception as e:
        logger.error(f"Transcription error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Cleanup
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
                wav = file_path.rsplit(".", 1)[0] + "_converted.wav"
                if os.path.exists(wav):
                    os.remove(wav)
            except:
                pass


@app.post("/api/process", response_model=FinalNotes)
async def process_lecture(file: UploadFile = File(...)):
    """
    Full processing pipeline:
    1. Save audio file
    2. Convert to WAV
    3. Split into chunks with overlap
    4. Transcribe all chunks
    5. Merge transcript
    6. Analyze lecture type
    7. Generate structured notes (Pass 1)
    8. Beautify notes (Pass 2)
    9. Parse into sections
    10. Return final structured output
    """
    file_path = None
    wav_path = None
    
    try:
        # === STEP 1: Save uploaded file ===
        file_id = str(uuid.uuid4())[:8]
        file_ext = file.filename.split(".")[-1] if "." in file.filename else "webm"
        file_path = os.path.join(TEMP_DIR, f"{file_id}.{file_ext}")
        
        with open(file_path, "wb") as f:
            content = await file.read()
            f.write(content)
        
        file_size_mb = len(content) / (1024 * 1024)
        logger.info(f"=== PIPELINE START === File: {file.filename} ({file_size_mb:.1f} MB)")
        
        # === STEP 2: Convert to WAV ===
        logger.info("Step 2: Converting to WAV...")
        wav_path = convert_to_wav(file_path)
        
        # === STEP 3: Split into chunks ===
        logger.info("Step 3: Splitting audio into chunks...")
        chunk_paths = split_audio(wav_path, chunk_duration=20, overlap=2)
        logger.info(f"Created {len(chunk_paths)} chunks")
        
        # === STEP 4 & 5: Transcribe and merge ===
        logger.info("Step 4: Transcribing chunks...")
        if len(chunk_paths) == 1 and chunk_paths[0] == wav_path:
            transcript = transcribe_audio(wav_path)
        else:
            transcript = transcribe_chunks(chunk_paths)
        
        if not transcript or len(transcript.strip()) < 2:
            # Instead of rejecting, use a fallback message so processing continues
            logger.warning("Transcript is very short or empty, using fallback")
            transcript = transcript.strip() if transcript else ""
            if not transcript:
                transcript = "[No speech detected in the recording]"
        
        logger.info(f"Step 5: Full transcript: {len(transcript)} chars")
        
        # === STEP 6: Analyze lecture ===
        logger.info("Step 6: Analyzing lecture content...")
        analysis = analyze_lecture(transcript)
        logger.info(f"Analysis: {analysis.model_dump()}")
        
        # === STEP 7: Generate notes (Pass 1) ===
        logger.info("Step 7: Generating structured notes...")
        raw_notes = generate_notes(transcript, analysis)
        
        # === STEP 8: Beautify notes (Pass 2) ===
        logger.info("Step 8: Beautifying notes...")
        beautified_notes = beautify_notes(raw_notes)
        
        # === STEP 8.5: Enhance notes (Pass 3) ===
        logger.info("Step 8.5: Generating AI Enhanced Explanation...")
        try:
            enhancement = enhance_notes(beautified_notes, analysis)
            if enhancement and len(enhancement.strip()) > 50:
                beautified_notes = beautified_notes.rstrip() + "\n\n" + enhancement
                logger.info("Enhancement appended to notes successfully")
            else:
                logger.warning("Enhancement was too short or empty, skipping")
        except Exception as e:
            logger.warning(f"Enhancement failed (non-fatal): {e}")
        
        # === STEP 9: Parse into sections ===
        logger.info("Step 9: Parsing into sections...")
        sections = parse_sections(beautified_notes)
        topic = extract_topic(beautified_notes)
        
        # === STEP 10: Build final output ===
        final_notes = FinalNotes(
            topic=topic,
            sections=sections,
            formatted_markdown=beautified_notes,
            transcript=transcript,
            analysis=analysis
        )
        
        logger.info(f"=== PIPELINE COMPLETE === Topic: {topic}")
        return final_notes
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Pipeline error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")
    finally:
        # Cleanup temp files
        try:
            if wav_path:
                cleanup_chunks(wav_path)
                if os.path.exists(wav_path) and wav_path != file_path:
                    os.remove(wav_path)
            if file_path and os.path.exists(file_path):
                os.remove(file_path)
        except Exception as e:
            logger.warning(f"Cleanup error: {e}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001, log_level="info")
