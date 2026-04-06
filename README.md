# 🎓 VidyaSetu — AI for Inclusive Education

A combined platform featuring two powerful AI-driven educational tools designed to make learning more accessible for everyone.

---

## 📦 Projects

### 1. Class Catcher — AI Lecture Notes
Record lectures and transform them into beautifully structured, searchable notes.

**Stack:** React (Vite) + Node.js/Express + FastAPI + Whisper  
**Ports:** Frontend `:5173` | Backend `:5000` | AI Service `:8000`

### 2. Blind Spot — Vision AI for Visually Impaired
Real-time scene description using your camera, powered by local LLaVA model via Ollama.

**Stack:** Vanilla HTML/CSS/JS + Node.js/Express + Ollama LLaVA  
**Ports:** Frontend `:3000` | Backend `:5001` | Ollama `:11434`

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** 18+
- **Python** 3.9+
- **MongoDB** (for Class Catcher)
- **Ollama** (for Blind Spot) — [install here](https://ollama.com)
- **FFmpeg** (for audio processing)

### Landing Page
```bash
cd Combined-project
npx -y serve -s . -l 8080
```
Open `http://localhost:8080`

---

### Class Catcher

```bash
# 1. AI Service (Python)
cd class-catcher/ai-service
python -m venv venv
venv\Scripts\activate      # Windows
pip install -r requirements.txt
python main.py              # Runs on :8000

# 2. Backend (Node.js)
cd class-catcher/backend
npm install
npm start                   # Runs on :5000

# 3. Frontend (React)
cd class-catcher/frontend
npm install
npm run dev                 # Runs on :5173
```

---

### Blind Spot

```bash
# 1. Start Ollama & pull LLaVA
ollama serve
ollama pull llava

# 2. Backend
cd blind-spot/backend
npm install
npm start                   # Runs on :5001

# 3. Frontend
cd blind-spot/frontend
npx -y serve -s . -l 3000  # Runs on :3000
```

---

## 📁 Project Structure

```
Combined-project/
├── index.html            ← Landing page
├── styles.css            ← Landing page styles
├── README.md             ← This file
├── class-catcher/
│   ├── frontend/         ← React + Vite
│   ├── backend/          ← Node.js + Express + MongoDB
│   └── ai-service/       ← FastAPI + Whisper
└── blind-spot/
    ├── frontend/         ← Vanilla HTML/CSS/JS
    └── backend/          ← Node.js + Express → Ollama
```

---

## 📝 License

All rights reserved © 2026 VidyaSetu
