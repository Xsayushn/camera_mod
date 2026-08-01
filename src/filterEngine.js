import { SpatialFxEngine } from './spatialFxEngine.js';
import { AirDrawEngine } from './airDrawEngine.js';
import { LandmarkSmoother } from './landmarkSmoother.js';

/**
 * High Performance Real-time Canvas & Spatial Filter Engine (60 FPS)
 * Includes Landmark Temporal Smoother and TouchDesigner Studio HUD Overlay.
 */
export class FilterEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.currentFilter = 'normal';
    this.intensity = 1.0;
    this.showSkeleton = true;
    this.particles = [];
    this.matrixColumns = [];
    this.filterRegistry = new Map();

    // FPS Counter metrics
    this.fps = 60;
    this.lastFrameTime = performance.now();
    this.frameCount = 0;

    // Engines & Smoother
    this.spatialFxEngine = new SpatialFxEngine(canvas);
    this.airDrawEngine = new AirDrawEngine();
    this.landmarkSmoother = new LandmarkSmoother(0.4);

    this.registerDefaultFilters();
  }

  registerFilter(id, renderFn, meta = {}) {
    this.filterRegistry.set(id, {
      renderFn,
      meta: {
        name: meta.name || id,
        emoji: meta.emoji || '✨',
        description: meta.description || '',
        ...meta
      }
    });
  }

  setFilter(filterId) {
    if (this.filterRegistry.has(filterId)) {
      this.currentFilter = filterId;
    }
  }

  setSpatialMode(modeId) {
    this.spatialFxEngine.activeMode = modeId;
    if (modeId === 'airDraw') {
      this.airDrawEngine.enabled = true;
    } else {
      this.airDrawEngine.enabled = false;
    }
  }

  registerDefaultFilters() {
    this.registerFilter('normal', (ctx, video, canvas) => {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }, { name: 'Original', emoji: '📷', description: 'Clean Camera Stream' });

    this.registerFilter('cyberpunk', (ctx, video, canvas, landmarks, intensity) => {
      ctx.save();
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'color-dodge';
      ctx.fillStyle = `rgba(0, 243, 255, ${0.4 * intensity})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255, 0, 127, ${0.3 * intensity})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.globalCompositeOperation = 'overlay';
      ctx.drawImage(canvas, 0, 0);
      ctx.restore();
    }, { name: 'Cyberpunk', emoji: '🌆', description: 'Neon Cyan & Pink Glow' });

    this.registerFilter('vintage', (ctx, video, canvas, landmarks, intensity) => {
      ctx.save();
      ctx.filter = `sepia(${80 * intensity}%) contrast(${110 * intensity}%) brightness(95%)`;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.filter = 'none';

      const grad = ctx.createRadialGradient(
        canvas.width / 2, canvas.height / 2, canvas.width * 0.3,
        canvas.width / 2, canvas.height / 2, canvas.width * 0.75
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(40, 20, 0, ${0.65 * intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }, { name: 'Vintage', emoji: '🎞️', description: 'Retro Film Sepia' });

    this.registerFilter('matrix', (ctx, video, canvas, landmarks, intensity, engine) => {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 10, 0, 0.25)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.globalAlpha = 0.35;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1.0;

      const fontSize = 16;
      const columns = Math.floor(canvas.width / fontSize);

      if (engine.matrixColumns.length !== columns) {
        engine.matrixColumns = Array.from({ length: columns }, () => Math.floor(Math.random() * -50));
      }

      ctx.fillStyle = '#0f0';
      ctx.font = `${fontSize}px monospace`;
      const chars = '0123456789ABCDEFｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ';

      for (let i = 0; i < engine.matrixColumns.length; i++) {
        const char = chars[Math.floor(Math.random() * chars.length)];
        const x = i * fontSize;
        const y = engine.matrixColumns[i] * fontSize;

        ctx.fillStyle = Math.random() > 0.9 ? '#fff' : '#00ff66';
        ctx.fillText(char, x, y);

        if (y > canvas.height && Math.random() > 0.975) {
          engine.matrixColumns[i] = 0;
        }
        engine.matrixColumns[i]++;
      }
      ctx.restore();
    }, { name: 'Matrix', emoji: '🟢', description: 'Digital Code Rain' });

    this.registerFilter('thermal', (ctx, video, canvas, landmarks, intensity) => {
      ctx.save();
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;

      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const val = Math.min(255, Math.max(0, lum * intensity));

        if (val < 64) {
          data[i] = 0; data[i + 1] = val * 4; data[i + 2] = 255;
        } else if (val < 128) {
          data[i] = 0; data[i + 1] = 255; data[i + 2] = 255 - (val - 64) * 4;
        } else if (val < 192) {
          data[i] = (val - 128) * 4; data[i + 1] = 255; data[i + 2] = 0;
        } else {
          data[i] = 255; data[i + 1] = 255 - (val - 192) * 4; data[i + 2] = (val - 192) * 4;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      ctx.restore();
    }, { name: 'Thermal', emoji: '🔥', description: 'Infrared Heat Vision' });

    this.registerFilter('hologram', (ctx, video, canvas, landmarks, intensity) => {
      ctx.save();
      const shift = Math.floor(10 * intensity * (Math.random() > 0.5 ? 1 : -1));
      ctx.drawImage(video, shift, 0, canvas.width, canvas.height);

      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = 'rgba(0, 255, 255, 0.4)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      for (let y = 0; y < canvas.height; y += 4) {
        ctx.fillRect(0, y, canvas.width, 2);
      }
      ctx.restore();
    }, { name: 'Hologram', emoji: '💿', description: 'RGB Split Glitch' });

    this.registerFilter('particle', (ctx, video, canvas, multiHandLandmarks, intensity, engine) => {
      ctx.save();
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      if (multiHandLandmarks) {
        multiHandLandmarks.forEach(landmarks => {
          const tips = [4, 8, 12, 16, 20];
          tips.forEach(tipIdx => {
            const pt = landmarks[tipIdx];
            const px = (1 - pt.x) * canvas.width;
            const py = pt.y * canvas.height;

            for (let k = 0; k < 2; k++) {
              engine.particles.push({
                x: px + (Math.random() - 0.5) * 8,
                y: py + (Math.random() - 0.5) * 8,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4 - 2,
                life: 1.0,
                color: `hsl(${Math.floor(Math.random() * 360)}, 100%, 65%)`
              });
            }
          });
        });
      }

      for (let i = engine.particles.length - 1; i >= 0; i--) {
        const p = engine.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.03;

        if (p.life <= 0) {
          engine.particles.splice(i, 1);
          continue;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, 6 * p.life * intensity), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life;
        ctx.shadowBlur = 10;
        ctx.shadowColor = p.color;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }, { name: 'Magic Aura', emoji: '✨', description: 'Fingertip Particle Emitters' });
  }

  render(video, multiHandLandmarks, gestureDetection = null) {
    if (!video || video.readyState < 2) return;

    // Calculate real FPS
    const now = performance.now();
    this.frameCount++;
    if (now - this.lastFrameTime >= 500) {
      this.fps = Math.round((this.frameCount * 1000) / (now - this.lastFrameTime));
      this.frameCount = 0;
      this.lastFrameTime = now;
    }

    if (this.canvas.width !== video.videoWidth || this.canvas.height !== video.videoHeight) {
      this.canvas.width = video.videoWidth || 1280;
      this.canvas.height = video.videoHeight || 720;
    }

    // Temporal Landmark Smoothing
    const smoothedHands = this.landmarkSmoother.smooth(multiHandLandmarks);

    // 1. Base Background Filter
    const filterObj = this.filterRegistry.get(this.currentFilter) || this.filterRegistry.get('normal');
    filterObj.renderFn(this.ctx, video, this.canvas, smoothedHands, this.intensity, this);

    // 2. Air Drawing Finger Tracking & Calligraphy Layer
    if (smoothedHands && smoothedHands.length > 0) {
      const primaryHand = smoothedHands[0];
      const isPointing = gestureDetection && (gestureDetection.gesture === 'POINTING' || gestureDetection.gesture === 'OPEN_PALM');
      this.airDrawEngine.processIndexFinger(primaryHand[8], isPointing, this.canvas.width, this.canvas.height);
    }
    this.airDrawEngine.render(this.ctx);

    // 3. Render 3D Spatial Hand FX
    if (smoothedHands && smoothedHands.length > 0) {
      this.spatialFxEngine.renderSpatialFX(this.ctx, video, this.canvas, smoothedHands, this.intensity);
    }

    // 4. TouchDesigner Style Skeleton Visualizer
    if (this.showSkeleton && smoothedHands) {
      smoothedHands.forEach(landmarks => this.renderTouchDesignerSkeleton(landmarks));
    }

    // 5. TouchDesigner Studio Top-Left HUD Ticker (Reference Image Style!)
    this.renderTouchDesignerHUD();
  }

  renderTouchDesignerHUD() {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(10, 13, 26, 0.75)';
    ctx.strokeStyle = 'rgba(0, 253, 255, 0.3)';
    ctx.lineWidth = 1;

    // Top-Left Studio Parameter Box
    ctx.beginPath();
    ctx.roundRect(16, 16, 170, 48, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#00f3ff';
    ctx.fillText(`FPS: ${this.fps} (60.0)`, 26, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`MODE: ${this.spatialFxEngine.activeMode}`, 26, 52);

    ctx.restore();
  }

  renderTouchDesignerSkeleton(landmarks) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    const CONNECTIONS = [
      [0, 1], [1, 2], [2, 3], [3, 4],
      [0, 5], [5, 6], [6, 7], [7, 8],
      [5, 9], [9, 10], [10, 11], [11, 12],
      [9, 13], [13, 14], [14, 15], [15, 16],
      [13, 17], [17, 18], [18, 19], [19, 20],
      [0, 17]
    ];

    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#00ff33';
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#00ff33';

    CONNECTIONS.forEach(([i, j]) => {
      const p1 = landmarks[i];
      const p2 = landmarks[j];
      ctx.beginPath();
      ctx.moveTo((1 - p1.x) * w, p1.y * h);
      ctx.lineTo((1 - p2.x) * w, p2.y * h);
      ctx.stroke();
    });

    landmarks.forEach((pt) => {
      const px = (1 - pt.x) * w;
      const py = pt.y * h;

      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#ff0000';
      ctx.shadowBlur = 12;
      ctx.shadowColor = '#ff0000';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = 0;
      ctx.fill();
    });

    ctx.restore();
  }

  getFiltersList() {
    const list = [];
    for (const [id, val] of this.filterRegistry.entries()) {
      list.push({
        id,
        ...val.meta
      });
    }
    return list;
  }
}
