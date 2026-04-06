const express = require('express');
const cors = require('cors');
const multer = require('multer');
const http = require('http');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 5001;

// --- Middleware ---
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));

// Multer: store uploads in memory (no disk I/O)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5 MB max
});

// --- Health check ---
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// --- Ollama health probe ---
app.get('/ollama-status', async (_req, res) => {
  try {
    const data = await ollamaRequest('/api/tags', 'GET');
    const models = data.models || [];
    const hasLlava = models.some(m => m.name && m.name.toLowerCase().includes('llava'));
    res.json({ running: true, hasLlava, models: models.map(m => m.name) });
  } catch (err) {
    res.json({ running: false, hasLlava: false, error: err.message });
  }
});

// --- Main analysis endpoint ---
app.post('/analyze', upload.single('image'), async (req, res) => {
  const start = Date.now();

  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image provided' });
    }

    // Convert buffer to base64
    const base64Image = req.file.buffer.toString('base64');

    const prompt = `You are a vision assistant for a blind person.
Describe exactly what you see in this image clearly and simply.
Focus on:
- people and what they are doing
- any text, signs, or writing visible
- important objects, surroundings, and spatial layout
Do NOT assume any specific setting. Describe the actual scene as it appears.
Keep the response short (2-3 sentences max).`;

    // Build Ollama payload
    const payload = {
      model: 'llava',
      prompt: prompt,
      images: [base64Image],
      stream: false,
      options: {
        temperature: 0.3,
        num_predict: 120   // keep output short
      }
    };

    console.log(`[${ts()}] 📸 Received frame (${(req.file.size / 1024).toFixed(1)} KB) — sending to LLaVA...`);

    const result = await ollamaRequest('/api/generate', 'POST', payload, 90000);
    const description = (result.response || '').trim();

    if (!description) {
      return res.status(502).json({ error: 'LLaVA returned empty response' });
    }

    const elapsed = Date.now() - start;
    console.log(`[${ts()}] ✅ Response in ${elapsed}ms: "${description.substring(0, 80)}..."`);

    return res.json({
      description,
      processingTime: elapsed,
      model: result.model || 'llava'
    });

  } catch (err) {
    const elapsed = Date.now() - start;
    console.error(`[${ts()}] ❌ Error after ${elapsed}ms:`, err.message);

    if (err.message.includes('ECONNREFUSED')) {
      return res.status(503).json({
        error: 'Ollama is not running. Start it with: ollama serve',
        hint: 'Then pull the model: ollama pull llava'
      });
    }
    if (err.message.includes('timeout') || err.message.includes('Timeout')) {
      return res.status(504).json({
        error: 'LLaVA took too long to respond. Try again.',
        hint: 'Processing can be slow on first run while model loads.'
      });
    }
    return res.status(500).json({ error: err.message });
  }
});

// -----------------------------------------------------------
// Ollama HTTP helper (native http — zero extra dependencies)
// -----------------------------------------------------------
function ollamaRequest(urlPath, method = 'POST', body = null, timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: '127.0.0.1',
      port: 11434,
      path: urlPath,
      method,
      headers: { 'Content-Type': 'application/json' },
      timeout: timeoutMs
    };

    const req = http.request(options, (res) => {
      let chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try {
          const raw = Buffer.concat(chunks).toString();
          resolve(JSON.parse(raw));
        } catch (e) {
          reject(new Error('Invalid JSON from Ollama: ' + e.message));
        }
      });
    });

    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    req.on('error', reject);

    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function ts() {
  return new Date().toLocaleTimeString();
}

// --- Start server ---
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════╗
║   🔮 Blind Spot Backend — Ready             ║
║   http://localhost:${PORT}                      ║
║                                              ║
║   Endpoints:                                 ║
║     GET  /health        — Server health      ║
║     GET  /ollama-status — Ollama check       ║
║     POST /analyze       — Process frame      ║
╚══════════════════════════════════════════════╝
  `);
});
