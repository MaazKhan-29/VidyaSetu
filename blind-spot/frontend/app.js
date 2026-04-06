/* ========================================
   BLIND SPOT — Application Controller
   Complete camera → AI → speech pipeline
   ======================================== */

const BACKEND_URL = 'http://localhost:5001';

const app = {
  // State
  stream: null,
  cameraOn: false,
  capturing: false,
  captureInterval: null,
  frameRate: 3,          // seconds between captures
  voiceSpeed: 1,
  language: 'en-US',
  lastDescription: '',
  history: [],
  maxHistory: 5,
  isProcessing: false,
  isDark: true,

  // DOM cache (populated on init)
  el: {},

  // ─────────────────────────────────────
  // INITIALIZATION
  // ─────────────────────────────────────
  async initialize() {
    this.cacheDom();

    // Check backend + Ollama before proceeding
    const backendOk = await this.checkBackend();
    if (!backendOk) {
      this.showStartupError('Backend server not running. Start it with: cd backend && npm start');
      return;
    }

    const ollamaOk = await this.checkOllama();
    if (!ollamaOk) {
      // Allow continuing — they might start Ollama later
      console.warn('Ollama not detected, continuing anyway');
    }

    // Transition to main app
    document.getElementById('startupOverlay').classList.add('hidden');
    document.getElementById('mainApp').classList.remove('hidden');
  },

  cacheDom() {
    const ids = [
      'videoPreview', 'captureCanvas', 'cameraPlaceholder', 'processingOverlay',
      'btnToggleCamera', 'btnCameraIcon', 'btnCameraText',
      'btnToggleCapture', 'btnCaptureIcon', 'btnCaptureText',
      'frameRateSlider', 'frameRateValue',
      'statusBadge', 'statusText',
      'cameraIndicator', 'cameraIndicatorText',
      'aiIndicator', 'aiIndicatorText',
      'currentDescription', 'descTimestamp', 'descProcessTime',
      'btnRepeat', 'voiceSpeed', 'voiceLang',
      'historyList',
      'systemStatus', 'systemStatusText'
    ];
    ids.forEach(id => { this.el[id] = document.getElementById(id); });
  },

  // ─────────────────────────────────────
  // HEALTH CHECKS
  // ─────────────────────────────────────
  async checkBackend() {
    try {
      const res = await fetch(`${BACKEND_URL}/health`, { signal: AbortSignal.timeout(3000) });
      return res.ok;
    } catch { return false; }
  },

  async checkOllama() {
    try {
      const res = await fetch(`${BACKEND_URL}/ollama-status`, { signal: AbortSignal.timeout(5000) });
      const data = await res.json();
      if (!data.running) {
        this.showSystemStatus('⚠️ Ollama is not running. Start with: ollama serve && ollama pull llava');
        return false;
      }
      if (!data.hasLlava) {
        this.showSystemStatus('⚠️ LLaVA model not found. Run: ollama pull llava');
        return false;
      }
      return true;
    } catch {
      this.showSystemStatus('⚠️ Could not check Ollama status');
      return false;
    }
  },

  showStartupError(msg) {
    const btn = document.getElementById('btnStart');
    btn.textContent = '❌ ' + msg;
    btn.style.background = 'rgba(248,113,113,0.2)';
    btn.style.boxShadow = 'none';
    btn.style.fontSize = '0.85rem';
    // Allow retry after 3s
    setTimeout(() => {
      btn.innerHTML = '<span class="btn-start-icon">🔄</span> Retry';
      btn.style.background = '';
      btn.style.boxShadow = '';
      btn.style.fontSize = '';
    }, 3000);
  },

  // ─────────────────────────────────────
  // CAMERA
  // ─────────────────────────────────────
  async toggleCamera() {
    if (this.cameraOn) {
      this.stopCamera();
    } else {
      await this.startCamera();
    }
  },

  async startCamera() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'environment' },
        audio: false
      });

      this.el.videoPreview.srcObject = this.stream;
      this.el.cameraPlaceholder.classList.add('hidden');
      this.cameraOn = true;

      // Update UI
      this.el.btnCameraIcon.textContent = '⏹';
      this.el.btnCameraText.textContent = 'Stop Camera';
      this.el.btnToggleCamera.classList.remove('btn-primary');
      this.el.btnToggleCamera.classList.add('btn-danger');
      this.el.btnToggleCapture.disabled = false;

      this.setStatus('on', 'Camera On');
      this.setCameraIndicator('on', 'LIVE');

    } catch (err) {
      console.error('Camera error:', err);
      if (err.name === 'NotAllowedError') {
        this.showSystemStatus('📷 Camera permission denied. Please allow camera access and refresh.');
      } else if (err.name === 'NotFoundError') {
        this.showSystemStatus('📷 No camera found on this device.');
      } else {
        this.showSystemStatus('📷 Camera error: ' + err.message);
      }
    }
  },

  stopCamera() {
    // Stop capture first
    if (this.capturing) this.stopCapture();

    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    this.el.videoPreview.srcObject = null;
    this.el.cameraPlaceholder.classList.remove('hidden');
    this.cameraOn = false;

    // Update UI
    this.el.btnCameraIcon.textContent = '▶';
    this.el.btnCameraText.textContent = 'Start Camera';
    this.el.btnToggleCamera.classList.add('btn-primary');
    this.el.btnToggleCamera.classList.remove('btn-danger');
    this.el.btnToggleCapture.disabled = true;

    this.setStatus('off', 'Camera Off');
    this.setCameraIndicator('off', 'OFF');
  },

  // ─────────────────────────────────────
  // CAPTURE LOOP
  // ─────────────────────────────────────
  toggleCapture() {
    if (this.capturing) {
      this.stopCapture();
    } else {
      this.startCapture();
    }
  },

  startCapture() {
    if (!this.cameraOn) return;
    this.capturing = true;

    this.el.btnCaptureIcon.textContent = '⏹';
    this.el.btnCaptureText.textContent = 'Stop Analysis';
    this.el.btnToggleCapture.classList.remove('btn-accent');
    this.el.btnToggleCapture.classList.add('btn-danger');

    this.setStatus('on', 'Analyzing');

    // Capture immediately, then at interval
    this.captureAndAnalyze();
    this.captureInterval = setInterval(() => {
      if (!this.isProcessing) {
        this.captureAndAnalyze();
      }
    }, this.frameRate * 1000);
  },

  stopCapture() {
    this.capturing = false;
    if (this.captureInterval) {
      clearInterval(this.captureInterval);
      this.captureInterval = null;
    }

    this.el.btnCaptureIcon.textContent = '⏺';
    this.el.btnCaptureText.textContent = 'Start Analysis';
    this.el.btnToggleCapture.classList.add('btn-accent');
    this.el.btnToggleCapture.classList.remove('btn-danger');

    this.el.processingOverlay.classList.add('hidden');
    this.setStatus('on', 'Camera On');
    this.setAiIndicator('off', 'Idle');
  },

  // ─────────────────────────────────────
  // CAPTURE → ANALYZE PIPELINE
  // ─────────────────────────────────────
  async captureAndAnalyze() {
    if (this.isProcessing || !this.cameraOn) return;
    this.isProcessing = true;

    const video = this.el.videoPreview;
    const canvas = this.el.captureCanvas;

    // Resize to 320x240 for speed
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, 320, 240);

    // Show processing state
    this.el.processingOverlay.classList.remove('hidden');
    this.setAiIndicator('busy', 'Processing');
    this.setStatus('processing', 'AI Processing');

    try {
      // Convert canvas to blob (JPEG, quality 0.6 for speed)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.6));

      const formData = new FormData();
      formData.append('image', blob, 'frame.jpg');

      const res = await fetch(`${BACKEND_URL}/analyze`, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(90000) // 90s timeout for slow hardware
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Server error ${res.status}`);
      }

      const data = await res.json();
      const desc = data.description;

      // Skip if same as last description (duplicate avoidance)
      if (desc && desc !== this.lastDescription) {
        this.lastDescription = desc;
        this.displayDescription(desc, data.processingTime);
        this.speak(desc);
        this.addToHistory(desc);
        this.el.btnRepeat.disabled = false;
      }

    } catch (err) {
      console.error('Analysis error:', err);
      // Don't spam errors — just log and show indicator
      this.setAiIndicator('error', 'Error');

      if (err.message.includes('Failed to fetch') || err.message.includes('NetworkError')) {
        this.showSystemStatus('🔌 Backend connection lost. Is the server running?');
        this.stopCapture();
      }
    } finally {
      this.isProcessing = false;
      this.el.processingOverlay.classList.add('hidden');
      if (this.capturing) {
        this.setStatus('on', 'Analyzing');
        this.setAiIndicator('on', 'Active');
      }
    }
  },

  // ─────────────────────────────────────
  // DISPLAY
  // ─────────────────────────────────────
  displayDescription(text, processingTimeMs) {
    this.el.currentDescription.innerHTML = `<p>${this.escapeHtml(text)}</p>`;
    this.el.descTimestamp.textContent = `🕐 ${new Date().toLocaleTimeString()}`;
    if (processingTimeMs) {
      this.el.descProcessTime.textContent = `⚡ ${(processingTimeMs / 1000).toFixed(1)}s`;
    }
  },

  addToHistory(text) {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.history.unshift({ text, time });
    if (this.history.length > this.maxHistory) this.history.pop();
    this.renderHistory();
  },

  renderHistory() {
    if (this.history.length === 0) {
      this.el.historyList.innerHTML = '<p class="placeholder-text">No descriptions yet</p>';
      return;
    }
    this.el.historyList.innerHTML = this.history.map((item, i) => `
      <div class="history-item" onclick="app.speak('${this.escapeJs(item.text)}')" title="Click to replay">
        <span class="history-time">${item.time}</span>
        <span>${this.escapeHtml(item.text)}</span>
      </div>
    `).join('');
  },

  // ─────────────────────────────────────
  // TEXT-TO-SPEECH
  // ─────────────────────────────────────
  speak(text) {
    // Cancel any currently speaking
    window.speechSynthesis.cancel();

    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = this.voiceSpeed;
    utter.lang = this.language;
    utter.pitch = 1;
    utter.volume = 1;

    // Try to pick a good voice
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v => v.lang.startsWith(this.language.split('-')[0]) && v.localService);
    if (preferred) utter.voice = preferred;

    window.speechSynthesis.speak(utter);
  },

  repeatLast() {
    if (this.lastDescription) {
      this.speak(this.lastDescription);
    }
  },

  setVoiceSpeed(val) {
    this.voiceSpeed = parseFloat(val);
  },

  setLanguage(lang) {
    this.language = lang;
  },

  // ─────────────────────────────────────
  // FRAME RATE
  // ─────────────────────────────────────
  updateFrameRate(val) {
    this.frameRate = parseFloat(val);
    this.el.frameRateValue.textContent = val;

    // Restart interval if capturing
    if (this.capturing) {
      clearInterval(this.captureInterval);
      this.captureInterval = setInterval(() => {
        if (!this.isProcessing) this.captureAndAnalyze();
      }, this.frameRate * 1000);
    }
  },

  // ─────────────────────────────────────
  // UI HELPERS
  // ─────────────────────────────────────
  setStatus(type, text) {
    const badge = this.el.statusBadge;
    badge.className = `status-badge status-${type}`;
    this.el.statusText.textContent = text;
  },

  setCameraIndicator(type, text) {
    this.el.cameraIndicator.className = `indicator ${type}`;
    this.el.cameraIndicatorText.textContent = text;
  },

  setAiIndicator(type, text) {
    this.el.aiIndicator.className = `indicator ${type}`;
    this.el.aiIndicatorText.textContent = text;
  },

  showSystemStatus(msg) {
    this.el.systemStatusText.textContent = msg;
    this.el.systemStatus.classList.remove('hidden');
  },

  hideSystemStatus() {
    this.el.systemStatus.classList.add('hidden');
  },

  toggleDarkMode() {
    this.isDark = !this.isDark;
    document.body.classList.toggle('light-mode', !this.isDark);
  },

  // ─────────────────────────────────────
  // UTILITIES
  // ─────────────────────────────────────
  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },

  escapeJs(str) {
    return str.replace(/'/g, "\\'").replace(/\n/g, ' ');
  }
};

// Pre-load voices (some browsers need this)
if ('speechSynthesis' in window) {
  speechSynthesis.getVoices();
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
}
