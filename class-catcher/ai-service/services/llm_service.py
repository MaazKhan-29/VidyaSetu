import requests
import json
import re
import logging
from models.schemas import LectureAnalysis, NoteSections
from prompts.analysis import ANALYSIS_PROMPT
from prompts.notes_generation import NOTES_GENERATION_PROMPT
from prompts.beautifier import BEAUTIFIER_PROMPT
from prompts.enhancement import ENHANCEMENT_PROMPT

logger = logging.getLogger(__name__)

OLLAMA_BASE_URL = "http://localhost:11434"
DEFAULT_MODEL = "mistral"


def call_ollama(prompt: str, model: str = DEFAULT_MODEL, format_json: bool = False) -> str:
    """Call Ollama API with the given prompt."""
    url = f"{OLLAMA_BASE_URL}/api/generate"
    
    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "options": {
            "temperature": 0.3,
            "top_p": 0.9,
            "num_predict": 4096
        }
    }
    
    if format_json:
        payload["format"] = "json"
    
    logger.info(f"Calling Ollama ({model}), prompt length: {len(prompt)} chars")
    
    try:
        response = requests.post(url, json=payload, timeout=300)
        response.raise_for_status()
        result = response.json()
        text = result.get("response", "")
        logger.info(f"Ollama response: {len(text)} chars, eval duration: {result.get('eval_duration', 'N/A')}")
        return text
    except requests.exceptions.ConnectionError:
        logger.error("Cannot connect to Ollama. Is it running on localhost:11434?")
        raise Exception("Ollama is not running. Please start Ollama first.")
    except requests.exceptions.Timeout:
        logger.error("Ollama request timed out")
        raise Exception("LLM processing timed out. Try a shorter recording.")
    except Exception as e:
        logger.error(f"Ollama error: {e}")
        raise


def analyze_lecture(transcript: str) -> LectureAnalysis:
    """Step 1: Analyze the lecture transcript to detect content types."""
    prompt = ANALYSIS_PROMPT.format(transcript=transcript)
    
    response = call_ollama(prompt, format_json=True)
    
    try:
        # Try to parse JSON from the response
        data = json.loads(response)
        analysis = LectureAnalysis(**data)
        logger.info(f"Analysis: subject={analysis.subject}, type={analysis.type}")
        return analysis
    except (json.JSONDecodeError, Exception) as e:
        logger.warning(f"Failed to parse analysis JSON: {e}, using defaults")
        # Try to extract JSON from mixed text
        json_match = re.search(r'\{[^}]+\}', response, re.DOTALL)
        if json_match:
            try:
                data = json.loads(json_match.group())
                return LectureAnalysis(**data)
            except:
                pass
        return LectureAnalysis(
            subject="Mixed",
            type="Concept explanation",
            has_formulas=False,
            has_problems=False,
            has_questions=False,
            has_homework=False
        )


def generate_notes(transcript: str, analysis: LectureAnalysis) -> str:
    """Step 2: Generate structured notes based on transcript and analysis."""
    prompt = NOTES_GENERATION_PROMPT.format(
        transcript=transcript,
        subject=analysis.subject,
        lecture_type=analysis.type,
        has_formulas=analysis.has_formulas,
        has_problems=analysis.has_problems,
        has_questions=analysis.has_questions,
        has_homework=analysis.has_homework
    )
    
    raw_notes = call_ollama(prompt)
    logger.info(f"Generated raw notes: {len(raw_notes)} chars")
    return raw_notes


def beautify_notes(raw_notes: str) -> str:
    """Step 3: Beautify the raw notes for premium formatting."""
    prompt = BEAUTIFIER_PROMPT.format(raw_notes=raw_notes)
    
    beautified = call_ollama(prompt)
    logger.info(f"Beautified notes: {len(beautified)} chars")
    return beautified


def enhance_notes(beautified_notes: str, analysis: LectureAnalysis) -> str:
    """Step 4: Generate AI Enhanced Explanation to append to notes."""
    prompt = ENHANCEMENT_PROMPT.format(
        notes=beautified_notes,
        subject=analysis.subject,
        lecture_type=analysis.type,
        has_formulas=analysis.has_formulas,
        has_problems=analysis.has_problems
    )
    
    enhancement = call_ollama(prompt)
    
    # Post-process: strip # and * symbols from output (LLM often ignores instructions)
    # But preserve mermaid code blocks
    lines = enhancement.split("\n")
    cleaned_lines = []
    in_mermaid = False
    
    for line in lines:
        stripped = line.strip()
        if stripped.startswith("```mermaid"):
            in_mermaid = True
            cleaned_lines.append(line)
        elif stripped == "```" and in_mermaid:
            in_mermaid = False
            cleaned_lines.append(line)
        elif in_mermaid:
            # Keep mermaid content as-is
            cleaned_lines.append(line)
        else:
            # Remove leading # symbols (headers)
            clean = re.sub(r'^#{1,6}\s*', '', line)
            # Remove * used for bold/italic (but keep - for bullets and * in mermaid)
            clean = clean.replace('**', '').replace('*', '')
            cleaned_lines.append(clean)
    
    enhancement = "\n".join(cleaned_lines)
    logger.info(f"Enhancement generated: {len(enhancement)} chars")
    return enhancement


def parse_sections(markdown_notes: str) -> NoteSections:
    """Parse formatted markdown notes into structured sections."""
    sections = NoteSections()
    
    current_section = None
    current_items = []
    
    lines = markdown_notes.split("\n")
    
    section_map = {
        "concept": "concepts",
        "definition": "definitions",
        "formula": "formulas",
        "problem": "problems",
        "solved": "problems",
        "question": "qa",
        "q&a": "qa",
        "homework": "homework",
        "assignment": "homework",
        "revision": "revision",
        "quick revision": "revision",
    }
    
    for line in lines:
        stripped = line.strip()
        
        # Stop parsing at AI Enhanced Explanation boundary
        if "AI Enhanced Explanation" in stripped:
            break
        
        # Check if this is a section header (## or ###)
        if stripped.startswith("##"):
            # Save previous section
            if current_section and current_items:
                current_list = getattr(sections, current_section, [])
                current_list.extend(current_items)
                setattr(sections, current_section, current_list)
                current_items = []
            
            # Determine new section
            header_lower = stripped.lower()
            current_section = None
            for key, section_name in section_map.items():
                if key in header_lower:
                    current_section = section_name
                    break
        
        elif current_section and stripped:
            # Only count actual bullet items (- or *), not random lines
            if stripped.startswith("- ") or stripped.startswith("* "):
                item = stripped[2:].strip()
                # Skip placeholder lines
                if item and "not provided" not in item.lower() and len(item) > 3:
                    # Clean any remaining ** markers
                    item = item.replace("**", "")
                    current_items.append(item)
            elif stripped.startswith("Q:") or stripped.startswith("A:"):
                current_items.append(stripped)
    
    # Save last section
    if current_section and current_items:
        current_list = getattr(sections, current_section, [])
        current_list.extend(current_items)
        setattr(sections, current_section, current_list)
    
    return sections


def extract_topic(markdown_notes: str) -> str:
    """Extract the topic from the notes header."""
    for line in markdown_notes.split("\n"):
        if line.strip().startswith("# ") and "Topic:" in line:
            topic = line.split("Topic:", 1)[-1].strip()
            return topic
        elif line.strip().startswith("# ") and not line.strip().startswith("##"):
            return line.strip().lstrip("# ").strip()
    return "Lecture Notes"
