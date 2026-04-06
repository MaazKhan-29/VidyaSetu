import os
import logging

# Force CPU mode before importing CTranslate2/faster-whisper
# This prevents the cublas64_12.dll loading error on systems without CUDA
os.environ["CUDA_VISIBLE_DEVICES"] = ""
os.environ["CT2_CUDA_ALLOW_FP16"] = "0"

from faster_whisper import WhisperModel

logger = logging.getLogger(__name__)

# Global model instance (loaded once)
_model = None


def get_model(model_size: str = "small") -> WhisperModel:
    """Load and cache the Whisper model. Using 'small' for better accuracy."""
    global _model
    if _model is None:
        logger.info(f"Loading faster-whisper model: {model_size}")
        _model = WhisperModel(
            model_size,
            device="cpu",
            compute_type="int8"
        )
        logger.info(f"Model loaded on CPU with int8 ({model_size})")
    return _model


def _filter_hallucinations(text: str) -> str:
    """
    Remove common Whisper hallucination patterns:
    - Repeated phrases/sentences
    - Generic filler text Whisper produces on silence
    - Extremely short repeated segments
    """
    if not text:
        return text
    
    # Known Whisper hallucination phrases (produced on silence/noise)
    hallucination_phrases = [
        "thank you for watching",
        "thanks for watching",
        "please subscribe",
        "like and subscribe",
        "thank you for listening",
        "thanks for listening",
        "see you in the next video",
        "bye bye",
        "the end",
        "subtitles by",
        "translated by",
        "amara.org",
        "www.",
        "http",
    ]
    
    lines = text.split(". ")
    filtered = []
    
    for line in lines:
        line_lower = line.strip().lower()
        
        # Skip known hallucination phrases
        if any(phrase in line_lower for phrase in hallucination_phrases):
            logger.info(f"Filtered hallucination: '{line.strip()[:60]}...'")
            continue
        
        # Skip if this exact line was already added (repeated segments)
        if filtered and line.strip().lower() == filtered[-1].strip().lower():
            logger.info(f"Filtered duplicate: '{line.strip()[:60]}...'")
            continue
        
        filtered.append(line)
    
    result = ". ".join(filtered)
    
    # Detect excessive repetition (same phrase repeated 3+ times)
    words = result.split()
    if len(words) > 20:
        # Check if more than 60% of text is the same 3-word phrase
        trigrams = [" ".join(words[i:i+3]).lower() for i in range(len(words)-2)]
        if trigrams:
            from collections import Counter
            most_common = Counter(trigrams).most_common(1)[0]
            if most_common[1] > len(trigrams) * 0.4:
                logger.warning(f"Detected hallucination loop: '{most_common[0]}' repeated {most_common[1]}x")
                # Remove the repeated parts, keep first occurrence
                seen_count = 0
                new_words = []
                i = 0
                while i < len(words):
                    trigram = " ".join(words[i:i+3]).lower()
                    if trigram == most_common[0]:
                        seen_count += 1
                        if seen_count <= 2:
                            new_words.extend(words[i:i+3])
                        i += 3
                    else:
                        new_words.append(words[i])
                        i += 1
                result = " ".join(new_words)
    
    return result.strip()


def transcribe_audio(file_path: str, language: str = "en") -> str:
    """
    Transcribe a single audio file using faster-whisper.
    
    Key accuracy settings:
    - language: explicitly set to avoid wrong detection
    - condition_on_previous_text=False: prevents hallucination cascading
    - no_speech_threshold: filters out silence/noise segments
    - compression_ratio_threshold: catches repetitive hallucinations
    """
    model = get_model()
    
    logger.info(f"Transcribing: {file_path} (language={language})")
    
    # High-accuracy transcription settings
    segments, info = model.transcribe(
        file_path,
        language=language,
        beam_size=5,
        best_of=3,
        patience=1.5,
        condition_on_previous_text=False,  # KEY: prevents hallucination cascading
        no_speech_threshold=0.5,           # Filter segments with no speech
        log_prob_threshold=-0.8,           # Filter low-confidence segments
        compression_ratio_threshold=2.4,   # Catch repetitive hallucinations
        vad_filter=True,
        vad_parameters=dict(
            min_silence_duration_ms=800,
            speech_pad_ms=300,
            threshold=0.35
        ),
        initial_prompt="This is a classroom lecture recording. The speaker is a teacher or professor explaining academic concepts to students."
    )
    
    logger.info(f"Detected language: {info.language} (probability: {info.language_probability:.2f})")
    
    text_parts = []
    for segment in segments:
        seg_text = segment.text.strip()
        if seg_text:
            text_parts.append(seg_text)
    
    full_text = " ".join(text_parts).strip()
    
    # Fallback: if VAD returned nothing, retry without VAD but keep other settings
    if not full_text or len(full_text) < 5:
        logger.warning("VAD filter returned empty/short result, retrying without VAD...")
        segments2, info2 = model.transcribe(
            file_path,
            language=language,
            beam_size=5,
            best_of=3,
            condition_on_previous_text=False,
            no_speech_threshold=0.4,
            compression_ratio_threshold=2.4,
            vad_filter=False,
            initial_prompt="This is a classroom lecture recording."
        )
        text_parts2 = []
        for segment in segments2:
            seg_text = segment.text.strip()
            if seg_text:
                text_parts2.append(seg_text)
        full_text = " ".join(text_parts2).strip()
        logger.info(f"No-VAD transcription: {len(full_text)} characters")
    
    # Filter out hallucinations
    full_text = _filter_hallucinations(full_text)
    
    logger.info(f"Transcription complete: {len(full_text)} characters")
    return full_text


def transcribe_chunks(chunk_paths: list[str], language: str = "en") -> str:
    """
    Transcribe multiple audio chunks and merge results.
    Handles overlap deduplication by trimming overlap regions.
    """
    model = get_model()
    
    all_texts = []
    
    for i, chunk_path in enumerate(chunk_paths):
        logger.info(f"Transcribing chunk {i + 1}/{len(chunk_paths)}: {chunk_path}")
        
        segments, info = model.transcribe(
            chunk_path,
            language=language,
            beam_size=5,
            best_of=3,
            patience=1.5,
            condition_on_previous_text=False,
            no_speech_threshold=0.5,
            log_prob_threshold=-0.8,
            compression_ratio_threshold=2.4,
            vad_filter=True,
            vad_parameters=dict(
                min_silence_duration_ms=800,
                speech_pad_ms=300,
                threshold=0.35
            ),
            initial_prompt="This is a classroom lecture recording. The speaker is a teacher or professor explaining academic concepts to students."
        )
        
        chunk_text = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
        
        # Fallback: retry without VAD if empty
        if not chunk_text or len(chunk_text) < 3:
            logger.warning(f"Chunk {i} VAD returned empty, retrying without VAD...")
            segments2, _ = model.transcribe(
                chunk_path,
                language=language,
                beam_size=5,
                best_of=3,
                condition_on_previous_text=False,
                no_speech_threshold=0.4,
                compression_ratio_threshold=2.4,
                vad_filter=False,
                initial_prompt="This is a classroom lecture recording."
            )
            chunk_text = " ".join(seg.text.strip() for seg in segments2 if seg.text.strip()).strip()
        
        # Filter hallucinations per chunk
        chunk_text = _filter_hallucinations(chunk_text)
        
        if chunk_text:
            # Simple overlap dedup: remove duplicate words at boundaries
            if all_texts and len(all_texts) > 0:
                prev_words = all_texts[-1].split()
                curr_words = chunk_text.split()
                
                # Check for overlap (last N words of prev match first N words of curr)
                max_overlap = min(15, len(prev_words), len(curr_words))
                best_overlap = 0
                
                for n in range(3, max_overlap + 1):
                    prev_tail = " ".join(prev_words[-n:]).lower()
                    curr_head = " ".join(curr_words[:n]).lower()
                    if prev_tail == curr_head:
                        best_overlap = n
                
                if best_overlap > 0:
                    chunk_text = " ".join(curr_words[best_overlap:])
                    logger.info(f"Removed {best_overlap} overlapping words")
            
            all_texts.append(chunk_text)
    
    full_transcript = " ".join(all_texts)
    
    # Final hallucination filter on merged text
    full_transcript = _filter_hallucinations(full_transcript)
    
    logger.info(f"Full transcript: {len(full_transcript)} characters from {len(chunk_paths)} chunks")
    return full_transcript
