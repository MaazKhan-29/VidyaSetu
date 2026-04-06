import subprocess
import os
import math
import logging

logger = logging.getLogger(__name__)


def get_audio_duration(file_path: str) -> float:
    """Get audio file duration in seconds using FFmpeg."""
    try:
        result = subprocess.run(
            [
                "ffprobe", "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                file_path
            ],
            capture_output=True, text=True, timeout=30
        )
        return float(result.stdout.strip())
    except Exception as e:
        logger.error(f"Failed to get audio duration: {e}")
        return 0.0


def split_audio(file_path: str, chunk_duration: int = 20, overlap: int = 2) -> list[str]:
    """
    Split audio file into chunks using FFmpeg.
    
    Args:
        file_path: Path to the input audio file
        chunk_duration: Duration of each chunk in seconds (15-30)
        overlap: Overlap between chunks in seconds
        
    Returns:
        List of paths to chunk audio files
    """
    temp_dir = os.path.join(os.path.dirname(file_path), "chunks")
    os.makedirs(temp_dir, exist_ok=True)
    
    # Get total duration
    total_duration = get_audio_duration(file_path)
    if total_duration <= 0:
        logger.warning("Could not determine duration, processing as single file")
        return [file_path]
    
    logger.info(f"Audio duration: {total_duration:.1f}s, chunk size: {chunk_duration}s, overlap: {overlap}s")
    
    # If short enough, don't chunk
    if total_duration <= chunk_duration + 5:
        return [file_path]
    
    chunk_paths = []
    step = chunk_duration - overlap
    num_chunks = math.ceil(total_duration / step)
    
    for i in range(num_chunks):
        start_time = i * step
        if start_time >= total_duration:
            break
            
        chunk_path = os.path.join(temp_dir, f"chunk_{i:04d}.wav")
        
        cmd = [
            "ffmpeg", "-y",
            "-i", file_path,
            "-ss", str(start_time),
            "-t", str(chunk_duration),
            "-ar", "16000",        # 16kHz for Whisper
            "-ac", "1",            # Mono
            "-acodec", "pcm_s16le",
            chunk_path
        ]
        
        try:
            subprocess.run(cmd, capture_output=True, timeout=60, check=True)
            if os.path.exists(chunk_path) and os.path.getsize(chunk_path) > 0:
                chunk_paths.append(chunk_path)
                logger.info(f"Created chunk {i}: {start_time}s - {start_time + chunk_duration}s")
        except subprocess.CalledProcessError as e:
            logger.error(f"FFmpeg error on chunk {i}: {e.stderr}")
        except Exception as e:
            logger.error(f"Error creating chunk {i}: {e}")
    
    if not chunk_paths:
        logger.warning("No chunks created, falling back to full file")
        return [file_path]
    
    logger.info(f"Created {len(chunk_paths)} chunks")
    return chunk_paths


def convert_to_wav(file_path: str) -> str:
    """Convert any audio format to 16kHz mono WAV for Whisper with noise reduction."""
    output_path = file_path.rsplit(".", 1)[0] + "_converted.wav"
    
    # Audio filters for cleaner input:
    # - highpass: remove low-frequency rumble/AC hum
    # - afftdn: FFT-based noise reduction
    # - loudnorm: normalize volume so quiet speech isn't missed
    audio_filter = "highpass=f=100,afftdn=nf=-25,loudnorm=I=-16:LRA=11:TP=-1.5"
    
    cmd = [
        "ffmpeg", "-y",
        "-i", file_path,
        "-af", audio_filter,
        "-ar", "16000",
        "-ac", "1",
        "-acodec", "pcm_s16le",
        output_path
    ]
    
    try:
        result = subprocess.run(cmd, capture_output=True, timeout=120, check=True)
        logger.info(f"Converted {file_path} → {output_path} (with noise reduction)")
        return output_path
    except subprocess.CalledProcessError as e:
        # Fallback: try without filters if they're not supported
        logger.warning(f"Conversion with filters failed, trying without: {e.stderr[:200] if e.stderr else ''}")
        cmd_simple = [
            "ffmpeg", "-y",
            "-i", file_path,
            "-ar", "16000",
            "-ac", "1",
            "-acodec", "pcm_s16le",
            output_path
        ]
        try:
            subprocess.run(cmd_simple, capture_output=True, timeout=120, check=True)
            logger.info(f"Converted {file_path} → {output_path} (without filters)")
            return output_path
        except Exception as e2:
            logger.error(f"Conversion failed: {e2}")
            return file_path
    except Exception as e:
        logger.error(f"Conversion failed: {e}")
        return file_path


def cleanup_chunks(file_path: str):
    """Remove temporary chunk files."""
    chunks_dir = os.path.join(os.path.dirname(file_path), "chunks")
    if os.path.exists(chunks_dir):
        for f in os.listdir(chunks_dir):
            try:
                os.remove(os.path.join(chunks_dir, f))
            except:
                pass
        try:
            os.rmdir(chunks_dir)
        except:
            pass
