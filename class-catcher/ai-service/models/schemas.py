from pydantic import BaseModel
from typing import List, Optional


class LectureAnalysis(BaseModel):
    subject: str = ""
    type: str = ""
    has_formulas: bool = False
    has_problems: bool = False
    has_questions: bool = False
    has_homework: bool = False


class NoteSections(BaseModel):
    concepts: List[str] = []
    definitions: List[str] = []
    formulas: List[str] = []
    problems: List[str] = []
    qa: List[str] = []
    homework: List[str] = []
    revision: List[str] = []


class FinalNotes(BaseModel):
    topic: str = ""
    sections: NoteSections = NoteSections()
    formatted_markdown: str = ""
    transcript: str = ""
    analysis: Optional[LectureAnalysis] = None


class ProcessingStatus(BaseModel):
    step: str = ""
    progress: int = 0
    message: str = ""
