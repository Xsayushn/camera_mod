import { CameraManager } from './cameraManager.js';
import { GestureDetector } from './gestureDetector.js';
import { FilterEngine } from './filterEngine.js';
import { audioEngine } from './audioEngine.js';
import { Hands } from '@mediapipe/hands';

class App {
  constructor() {
    // DOM Elements
    this.videoEl = document.getElementById('webcam');
    this.canvasEl = document.getElementById('filterCanvas');
    this.loadingOverlay = document.getElementById('loadingOverlay');
    this.hudGesture = document.getElementById('hudGesture');
    this.hudEmoji = document.getElementById('hudEmoji');
    this.hudLabel = document.getElementById('hudLabel');
    this.hudAction = document.getElementById('hudAction');
    this.holdProgressRing = document.getElementById('holdProgressRing');

    this.activeFilterNameEl = document.getElementById('activeFilterName');
    this.activeSpatialNameEl = document.getElementById('activeSpatialName');
    this.intensityValEl = document.getElementById('intensityVal');
    this.gpuStatusEl = document.getElementById('gpuStatus');

    this.filterListEl = document.getElementById('filterList');
    this.spatialListEl = document.getElementById('spatialList');
    this.countdownOverlay = document.getElementById('countdownOverlay');
    this.countdownNumberEl = document.getElementById('countdownNumber');

    // Air Draw Controls
    this.airDrawToolbar = document.getElementById('airDrawToolbar');
    this.brushSizeSlider = document.getElementById('brushSizeSlider');
    this.btnUndoDraw = document.getElementById('btnUndoDraw');
    this.btnRedoDraw = document.getElementById('btnRedoDraw');
    this.btnClearDraw = document.getElementById('btnClearDraw');

    this.btnFlipCam = document.getElementById('btnFlipCam');
    this.btnShutter = document.getElementById('btnShutter');
    this.btnToggleSkeleton = document.getElementById('btnToggleSkeleton');
    this.btnResetFilter = document.getElementById('btnResetFilter');
    this.btnSound = document.getElementById('btnSound');
    this.btnGuide = document.getElementById('btnGuide');
    this.btnCloseGuide = document.getElementById('btnCloseGuide');
    this.btnGallery = document.getElementById('btnGallery');
    this.btnCloseGallery = document.getElementById('btnCloseGallery');
    this.btnClearGallery = document.getElementById('btnClearGallery');

    this.guideModal = document.getElementById('guideModal');
    this.galleryDrawer = document.getElementById('galleryDrawer');
    this.galleryGrid = document.getElementById('galleryGrid');
    this.galleryCountEl = document.getElementById('galleryCount');
    this.gestureGuideGrid = document.getElementById('gestureGuideGrid');

    // Modules
    this.cameraManager = new CameraManager(this.videoEl);
    this.gestureDetector = new GestureDetector();
    this.filterEngine = new FilterEngine(this.canvasEl);

    // App State
    this.lastDetectedGesture = 'NONE';
    this.gestureHoldStartTime = 0;
    this.gestureHoldDuration = 700; // ms
    this.isCountdownActive = false;
    this.gallery = [];

    this.init();
  }

  async init() {
    this.renderSpatialPills();
    this.renderFilterPills();
    this.renderGestureGuide();
    this.bindEvents();

    try {
      await this.cameraManager.startStream();

      const hands = new Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
      });

      hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });

      hands.onResults((results) => this.onHandResults(results));

      const processFrame = async () => {
        if (this.videoEl.readyState >= 2 && !this.videoEl.paused) {
          await hands.send({ image: this.videoEl });
        }
        requestAnimationFrame(processFrame);
      };

      this.loadingOverlay.classList.add('hidden');
      processFrame();

    } catch (err) {
      console.error('Initialization error:', err);
      this.loadingOverlay.querySelector('h3').textContent = 'Camera Access Required';
      this.loadingOverlay.querySelector('p').textContent = 'Please allow webcam permissions & refresh.';
      this.loadingOverlay.querySelector('.loader-spinner').style.display = 'none';
    }
  }

  onHandResults(results) {
    const multiHands = results.multiHandLandmarks || [];
    let detection = null;

    if (multiHands.length > 0) {
      const primaryHand = multiHands[0];
      detection = this.gestureDetector.detect(primaryHand);
      if (detection) {
        this.handleGestureDetection(detection);
      }
    } else {
      this.resetGestureHUD();
    }

    // Pass gesture detection to FilterEngine for AirDraw pointing detection
    this.filterEngine.render(this.videoEl, multiHands, detection);
  }

  handleGestureDetection(detection) {
    const { gesture, meta, pinchFactor } = detection;

    this.filterEngine.intensity = pinchFactor;
    this.intensityValEl.textContent = `${Math.round(pinchFactor * 100)}%`;

    if (gesture === 'NONE' || !meta) {
      this.resetGestureHUD();
      return;
    }

    this.hudEmoji.textContent = meta.emoji || '🖐️';
    this.hudLabel.textContent = meta.label || gesture;
    this.hudAction.textContent = meta.description || meta.action || '';

    const now = Date.now();
    if (gesture === this.lastDetectedGesture) {
      const elapsed = now - this.gestureHoldStartTime;
      const progress = Math.min(1.0, elapsed / this.gestureHoldDuration);
      
      const strokeOffset = 150.79 * (1 - progress);
      this.holdProgressRing.style.strokeDashoffset = strokeOffset;

      if (progress >= 1.0 && this.gestureDetector.activeConfirmedGesture !== gesture) {
        this.gestureDetector.activeConfirmedGesture = gesture;
        this.executeGestureAction(gesture, meta);
      }
    } else {
      this.lastDetectedGesture = gesture;
      this.gestureHoldStartTime = now;
      this.gestureDetector.activeConfirmedGesture = 'NONE';
      this.holdProgressRing.style.strokeDashoffset = 150.79;
    }
  }

  resetGestureHUD() {
    this.hudEmoji.textContent = '🖐️';
    this.hudLabel.textContent = 'No Gesture';
    this.hudAction.textContent = 'Show hand to control';
    this.holdProgressRing.style.strokeDashoffset = 150.79;
    this.lastDetectedGesture = 'NONE';
    this.gestureDetector.activeConfirmedGesture = 'NONE';
  }

  executeGestureAction(gesture, meta) {
    audioEngine.playGestureConfirmSound();

    if (meta.action === 'SNAPSHOT') {
      this.triggerSnapshotCountdown();
    } else if (meta.filter) {
      this.setFilter(meta.filter);
    }
  }

  setFilter(filterId) {
    this.filterEngine.setFilter(filterId);
    const filterInfo = this.filterEngine.filterRegistry.get(filterId);
    if (filterInfo) {
      this.activeFilterNameEl.textContent = filterInfo.meta.name;
    }

    document.querySelectorAll('#filterList .filter-card').forEach(card => {
      card.classList.toggle('active', card.dataset.filter === filterId);
    });
  }

  setSpatialMode(spatialId) {
    this.filterEngine.setSpatialMode(spatialId);
    const spatialList = this.filterEngine.spatialFxEngine.getSpatialModesList();
    const item = spatialList.find(s => s.id === spatialId);
    if (item) {
      this.activeSpatialNameEl.textContent = item.name;
    }

    // Toggle Air Draw Toolbar visibility
    if (spatialId === 'airDraw') {
      this.airDrawToolbar.classList.remove('hidden');
    } else {
      this.airDrawToolbar.classList.add('hidden');
    }

    document.querySelectorAll('#spatialList .spatial-card').forEach(card => {
      card.classList.toggle('active', card.dataset.spatial === spatialId);
    });
  }

  triggerSnapshotCountdown() {
    if (this.isCountdownActive) return;
    this.isCountdownActive = true;

    this.countdownOverlay.classList.remove('hidden');
    let count = 3;
    this.countdownNumberEl.textContent = count;
    audioEngine.playCountdownTick();

    const timer = setInterval(() => {
      count--;
      if (count > 0) {
        this.countdownNumberEl.textContent = count;
        audioEngine.playCountdownTick();
      } else {
        clearInterval(timer);
        this.countdownOverlay.classList.add('hidden');
        this.takeSnapshot();
        this.isCountdownActive = false;
      }
    }, 900);
  }

  takeSnapshot() {
    audioEngine.playShutterSound();
    const dataUrl = this.canvasEl.toDataURL('image/png');
    this.gallery.unshift({
      id: Date.now(),
      url: dataUrl,
      timestamp: new Date().toLocaleTimeString()
    });
    this.updateGalleryUI();
  }

  updateGalleryUI() {
    this.galleryCountEl.textContent = this.gallery.length;

    if (this.gallery.length === 0) {
      this.galleryGrid.innerHTML = `
        <div class="empty-gallery">
          <span class="empty-icon">📷</span>
          <p>No snapshots yet! Use <strong>👌 OK gesture</strong> or tap shutter to take photos.</p>
        </div>
      `;
      return;
    }

    this.galleryGrid.innerHTML = this.gallery.map(item => `
      <div class="snap-card">
        <img src="${item.url}" alt="Snapshot ${item.timestamp}">
        <div class="snap-actions">
          <a href="${item.url}" download="gesturecam-${item.id}.png" class="snap-btn" title="Download">
            ⬇️
          </a>
          <button class="snap-btn btn-del" data-id="${item.id}" title="Delete">
            🗑️
          </button>
        </div>
      </div>
    `).join('');

    this.galleryGrid.querySelectorAll('.btn-del').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.currentTarget.dataset.id);
        this.gallery = this.gallery.filter(item => item.id !== id);
        this.updateGalleryUI();
      });
    });
  }

  renderSpatialPills() {
    const modes = this.filterEngine.spatialFxEngine.getSpatialModesList();
    this.spatialListEl.innerHTML = modes.map(s => `
      <button class="filter-card spatial-card ${s.id === 'cubePortal' ? 'active' : ''}" data-spatial="${s.id}">
        <span class="f-emoji">${s.emoji}</span>
        <span class="f-name">${s.name}</span>
      </button>
    `).join('');

    this.spatialListEl.querySelectorAll('.spatial-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const modeId = e.currentTarget.dataset.spatial;
        this.setSpatialMode(modeId);
        audioEngine.ensureContext();
      });
    });
  }

  renderFilterPills() {
    const filters = this.filterEngine.getFiltersList();
    this.filterListEl.innerHTML = filters.map(f => `
      <button class="filter-card ${f.id === 'normal' ? 'active' : ''}" data-filter="${f.id}">
        <span class="f-emoji">${f.emoji}</span>
        <span class="f-name">${f.name}</span>
      </button>
    `).join('');

    this.filterListEl.querySelectorAll('.filter-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const filterId = e.currentTarget.dataset.filter;
        this.setFilter(filterId);
        audioEngine.ensureContext();
      });
    });
  }

  renderGestureGuide() {
    const gestures = this.gestureDetector.getRegisteredGesturesList();
    this.gestureGuideGrid.innerHTML = gestures.map(g => `
      <div class="g-card">
        <span class="g-emoji">${g.emoji}</span>
        <span class="g-label">${g.label}</span>
        <span class="g-desc">${g.description || g.action || ''}</span>
      </div>
    `).join('');
  }

  bindEvents() {
    // Air Draw Panel Controls
    document.querySelectorAll('.color-swatch').forEach(swatch => {
      swatch.addEventListener('click', (e) => {
        document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
        e.currentTarget.classList.add('active');
        const color = e.currentTarget.dataset.color;
        this.filterEngine.airDrawEngine.setColor(color);
      });
    });

    this.brushSizeSlider.addEventListener('input', (e) => {
      const size = parseInt(e.target.value);
      this.filterEngine.airDrawEngine.setBrushSize(size);
    });

    this.btnUndoDraw.addEventListener('click', () => {
      this.filterEngine.airDrawEngine.undo();
    });

    this.btnRedoDraw.addEventListener('click', () => {
      this.filterEngine.airDrawEngine.redo();
    });

    this.btnClearDraw.addEventListener('click', () => {
      this.filterEngine.airDrawEngine.clear();
    });

    // Shutter button
    this.btnShutter.addEventListener('click', () => {
      audioEngine.ensureContext();
      this.triggerSnapshotCountdown();
    });

    // Flip Camera button
    this.btnFlipCam.addEventListener('click', async () => {
      audioEngine.ensureContext();
      try {
        await this.cameraManager.toggleCameraFacing();
      } catch (err) {
        console.error('Camera flip error:', err);
      }
    });

    // Toggle Skeleton
    this.btnToggleSkeleton.addEventListener('click', () => {
      audioEngine.ensureContext();
      this.filterEngine.showSkeleton = !this.filterEngine.showSkeleton;
      this.btnToggleSkeleton.classList.toggle('active', this.filterEngine.showSkeleton);
    });

    // Reset All
    this.btnResetFilter.addEventListener('click', () => {
      audioEngine.ensureContext();
      this.setFilter('normal');
      this.setSpatialMode('cubePortal');
      this.filterEngine.airDrawEngine.clear();
    });

    // Toggle Sound
    this.btnSound.addEventListener('click', () => {
      const enabled = audioEngine.toggleSound();
      document.getElementById('soundIcon').textContent = enabled ? '🔊' : '🔇';
    });

    // Modals & Drawers
    this.btnGuide.addEventListener('click', () => {
      audioEngine.ensureContext();
      this.guideModal.classList.remove('hidden');
    });

    this.btnCloseGuide.addEventListener('click', () => {
      this.guideModal.classList.add('hidden');
    });

    this.btnGallery.addEventListener('click', () => {
      audioEngine.ensureContext();
      this.galleryDrawer.classList.remove('hidden');
    });

    this.btnCloseGallery.addEventListener('click', () => {
      this.galleryDrawer.classList.add('hidden');
    });

    this.btnClearGallery.addEventListener('click', () => {
      this.gallery = [];
      this.updateGalleryUI();
    });

    window.addEventListener('click', (e) => {
      if (e.target === this.guideModal) this.guideModal.classList.add('hidden');
      if (e.target === this.galleryDrawer) this.galleryDrawer.classList.add('hidden');
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new App();
});
