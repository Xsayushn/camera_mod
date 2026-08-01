/**
 * Production-Grade Neon Calligraphy Air Drawing Engine
 * Features Bezier curve stroke smoothing, speed-sensitive width tapering,
 * multi-pass neon bloom, and fingertip spark particle trails.
 */
export class AirDrawEngine {
  constructor() {
    this.enabled = false;
    this.currentColor = '#00f3ff';
    this.brushSize = 8;
    this.isDrawing = false;
    this.currentStroke = [];
    this.strokes = [];
    this.undoStack = [];
    this.particles = [];

    this.offCanvas = document.createElement('canvas');
    this.offCtx = this.offCanvas.getContext('2d');
  }

  setSize(w, h) {
    if (this.offCanvas.width !== w || this.offCanvas.height !== h) {
      const temp = document.createElement('canvas');
      temp.width = this.offCanvas.width;
      temp.height = this.offCanvas.height;
      temp.getContext('2d').drawImage(this.offCanvas, 0, 0);

      this.offCanvas.width = w;
      this.offCanvas.height = h;
      this.offCtx.drawImage(temp, 0, 0);
    }
  }

  processIndexFinger(indexTipPt, isPointingGesture, canvasW, canvasH) {
    this.setSize(canvasW, canvasH);

    if (!this.enabled || !indexTipPt || !isPointingGesture) {
      if (this.isDrawing) {
        this.finishStroke();
      }
      return;
    }

    const x = (1 - indexTipPt.x) * canvasW;
    const y = indexTipPt.y * canvasH;

    // Emit spark particles at index tip while drawing
    for (let k = 0; k < 2; k++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 3,
        vy: (Math.random() - 0.5) * 3,
        life: 1.0,
        color: this.currentColor
      });
    }

    if (!this.isDrawing) {
      this.isDrawing = true;
      this.currentStroke = [{ x, y, width: this.brushSize }];
    } else {
      const lastPt = this.currentStroke[this.currentStroke.length - 1];
      const dist = Math.hypot(x - lastPt.x, y - lastPt.y);

      if (dist > 2) {
        // Speed-sensitive dynamic tapering
        const speed = Math.min(30, dist);
        const dynamicWidth = Math.max(2, this.brushSize * (1.2 - speed / 35));

        const newPt = { x, y, width: dynamicWidth };
        this.currentStroke.push(newPt);

        // Render smooth curve segment onto offscreen canvas
        if (this.currentStroke.length >= 3) {
          const p0 = this.currentStroke[this.currentStroke.length - 3];
          const p1 = this.currentStroke[this.currentStroke.length - 2];
          const p2 = newPt;
          this.drawSmoothBezier(this.offCtx, p0, p1, p2, this.currentColor);
        }
      }
    }
  }

  drawSmoothBezier(ctx, p0, p1, p2, color) {
    const mid1X = (p0.x + p1.x) / 2;
    const mid1Y = (p0.y + p1.y) / 2;
    const mid2X = (p1.x + p2.x) / 2;
    const mid2Y = (p1.y + p2.y) / 2;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer Neon Glow Pass
    ctx.lineWidth = p1.width * 1.8;
    ctx.strokeStyle = color;
    ctx.shadowBlur = p1.width * 2.5;
    ctx.shadowColor = color;
    ctx.globalAlpha = 0.6;

    ctx.beginPath();
    ctx.moveTo(mid1X, mid1Y);
    ctx.quadraticCurveTo(p1.x, p1.y, mid2X, mid2Y);
    ctx.stroke();

    // Inner Core Pass
    ctx.globalAlpha = 1.0;
    ctx.lineWidth = Math.max(2, p1.width * 0.7);
    ctx.strokeStyle = '#ffffff';
    ctx.shadowBlur = p1.width;
    ctx.shadowColor = color;

    ctx.beginPath();
    ctx.moveTo(mid1X, mid1Y);
    ctx.quadraticCurveTo(p1.x, p1.y, mid2X, mid2Y);
    ctx.stroke();

    ctx.restore();
  }

  finishStroke() {
    if (this.currentStroke.length > 0) {
      this.strokes.push({
        points: [...this.currentStroke],
        color: this.currentColor,
        size: this.brushSize
      });
      this.undoStack = [];
      this.currentStroke = [];
    }
    this.isDrawing = false;
  }

  render(targetCtx) {
    // 1. Draw persistent offscreen drawing canvas
    if (this.offCanvas.width > 0 && this.offCanvas.height > 0) {
      targetCtx.drawImage(this.offCanvas, 0, 0);
    }

    // 2. Render active fingertip spark particles
    targetCtx.save();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.04;

      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      targetCtx.beginPath();
      targetCtx.arc(p.x, p.y, Math.max(1, 4 * p.life), 0, Math.PI * 2);
      targetCtx.fillStyle = p.color;
      targetCtx.globalAlpha = p.life;
      targetCtx.shadowBlur = 8;
      targetCtx.shadowColor = p.color;
      targetCtx.fill();
    }
    targetCtx.restore();
  }

  undo() {
    if (this.strokes.length > 0) {
      const popped = this.strokes.pop();
      this.undoStack.push(popped);
      this.redrawAll();
    }
  }

  redo() {
    if (this.undoStack.length > 0) {
      const popped = this.undoStack.pop();
      this.strokes.push(popped);
      this.redrawAll();
    }
  }

  clear() {
    this.strokes = [];
    this.undoStack = [];
    this.currentStroke = [];
    this.particles = [];
    this.offCtx.clearRect(0, 0, this.offCanvas.width, this.offCanvas.height);
  }

  redrawAll() {
    this.offCtx.clearRect(0, 0, this.offCanvas.width, this.offCanvas.height);
    this.strokes.forEach(stroke => {
      if (stroke.points.length < 2) return;
      for (let i = 2; i < stroke.points.length; i++) {
        const p0 = stroke.points[i - 2];
        const p1 = stroke.points[i - 1];
        const p2 = stroke.points[i];
        this.drawSmoothBezier(this.offCtx, p0, p1, p2, stroke.color);
      }
    });
  }

  setColor(color) {
    this.currentColor = color;
  }

  setBrushSize(size) {
    this.brushSize = size;
  }

  toggleEnabled() {
    this.enabled = !this.enabled;
    if (!this.enabled && this.isDrawing) {
      this.finishStroke();
    }
    return this.enabled;
  }
}
