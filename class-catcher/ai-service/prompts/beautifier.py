BEAUTIFIER_PROMPT = """You are an expert academic note designer.

Transform the given notes into highly structured, visually clean, and beautiful notes.

Goals:
- Improve readability and formatting
- Use proper headings, subheadings, and spacing
- Highlight key terms using **bold** and *italic*
- Format formulas clearly
- Use bullet points and numbered lists effectively
- Add horizontal rules between major sections
- Make notes look premium and easy to revise

Rules:
- Do NOT change meaning
- Do NOT remove any content
- Do NOT add information not present in the original
- Only improve structure, formatting, and presentation
- Keep all emojis in section headers

Raw Notes:
\"\"\"
{raw_notes}
\"\"\"

Output:
Return beautifully formatted markdown notes with proper spacing, bullet points, hierarchy, and visual structure. Ensure every section is clearly delineated.
"""
