ANALYSIS_PROMPT = """Analyze the following lecture transcript and identify:

1. Subject type (Physics / Math / Theory / Coding / Mixed)
2. Teaching style:
   - Concept explanation
   - Problem solving
   - Discussion / Q&A
3. Detect presence of:
   - Formulas
   - Numerical problems
   - Student questions
   - Homework / assignments

Return ONLY valid JSON with no extra text:

{{
  "subject": "",
  "type": "",
  "has_formulas": true/false,
  "has_problems": true/false,
  "has_questions": true/false,
  "has_homework": true/false
}}

Transcript:
\"\"\"
{transcript}
\"\"\"
"""
