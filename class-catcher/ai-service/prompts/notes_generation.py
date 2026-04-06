NOTES_GENERATION_PROMPT = """Generate structured lecture notes from the transcript.

Adapt format dynamically based on content:
- If theory → focus on concepts & explanations
- If formulas → include formulas section
- If problems → include solved steps
- If questions → extract Q&A
- If homework → extract assignments

Rules:
- Remove filler words (um, uh, like, you know, etc.)
- Merge repeated ideas
- Maintain full coverage of all topics discussed
- Keep notes structured and revision-friendly
- Use clear, concise language

Lecture Analysis:
- Subject: {subject}
- Type: {lecture_type}
- Has Formulas: {has_formulas}
- Has Problems: {has_problems}
- Has Questions: {has_questions}
- Has Homework: {has_homework}

Transcript:
\"\"\"
{transcript}
\"\"\"

Output format (include only sections that have content):

# 📘 Topic: <Detected Topic>

## 🔹 Concepts
- ...

## 📖 Definitions
- Term: Definition...

## 🧮 Formulas
- Formula name: formula...

## 🧩 Solved Problems
- Problem statement
  - Step 1: ...
  - Step 2: ...
  - Answer: ...

## ❓ Student Questions & Answers
Q: ...
A: ...

## 📚 Homework / Assignments
- ...

## ⚡ Quick Revision
- 8-10 key points summarizing the entire lecture
"""
