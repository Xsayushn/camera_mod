import * as THREE from 'three';

/**
 * TouchDesigner-Style Interactive Spatial 3D Hand FX Engine
 * Production-Grade: Chromatic Aberration Shaders, Fisheye Refraction,
 * Organic Swaying Physics, and Tensile Elastic Web Vibration.
 */
export class SpatialFxEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.activeMode = 'cubePortal';
    this.time = 0;

    // Offscreen Canvas for Chromatic Aberration / Lens Shaders
    this.fxCanvas = document.createElement('canvas');
    this.fxCtx = this.fxCanvas.getContext('2d', { willReadFrequently: true });

    // Three.js 3D Offscreen Setup
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    this.camera.position.z = 5;

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setSize(640, 360);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.initThreeObjects();
  }

  initThreeObjects() {
    const orbGeo = new THREE.IcosahedronGeometry(0.8, 1);
    const orbMat = new THREE.MeshNormalMaterial({ wireframe: true });
    this.orbMesh = new THREE.Mesh(orbGeo, orbMat);
    this.scene.add(this.orbMesh);

    const coreGeo = new THREE.OctahedronGeometry(0.4, 0);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0x00f3ff, wireframe: true });
    this.coreMesh = new THREE.Mesh(coreGeo, coreMat);
    this.scene.add(this.coreMesh);

    this.hideAll3D();
  }

  hideAll3D() {
    this.orbMesh.visible = false;
    this.coreMesh.visible = false;
  }

  renderSpatialFX(ctx, video, canvas, multiHandLandmarks, intensity = 1.0) {
    if (!multiHandLandmarks || multiHandLandmarks.length === 0) return;

    this.time += 0.04;
    const w = canvas.width;
    const h = canvas.height;

    const getPoint = (pt) => ({
      x: (1 - pt.x) * w,
      y: pt.y * h,
      z: pt.z || 0
    });

    const hand1 = multiHandLandmarks[0];
    const hand2 = multiHandLandmarks[1] || null;

    const p1Index = getPoint(hand1[8]);
    const p1Wrist = getPoint(hand1[0]);

    let p2Index = p1Wrist;
    let p2Wrist = p1Wrist;

    if (hand2) {
      p2Index = getPoint(hand2[8]);
      p2Wrist = getPoint(hand2[0]);
    } else {
      p2Index = getPoint(hand1[0]);
    }

    const midX = (p1Index.x + p2Index.x) / 2;
    const midY = (p1Index.y + p2Index.y) / 2;
    const handDist = Math.hypot(p2Index.x - p1Index.x, p2Index.y - p1Index.y);

    // Laser connection line between hands
    if (hand2 || (this.activeMode !== 'none' && this.activeMode !== 'elasticWeb' && this.activeMode !== 'airDraw')) {
      ctx.save();
      ctx.lineWidth = 3 * intensity;
      ctx.strokeStyle = '#ffffff';
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#00f3ff';
      ctx.beginPath();
      ctx.moveTo(p1Index.x, p1Index.y);
      ctx.lineTo(p2Index.x, p2Index.y);
      ctx.stroke();

      // Outer laser aura
      ctx.lineWidth = 8 * intensity;
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.3)';
      ctx.stroke();
      ctx.restore();
    }

    switch (this.activeMode) {
      case 'cubePortal':
        this.renderHyperCubePortal(ctx, video, canvas, p1Index, p2Index, midX, midY, handDist, intensity);
        break;

      case 'lensPortal':
        this.renderLensPortal(ctx, video, canvas, p1Index, p2Index, midX, midY, handDist, intensity);
        break;

      case 'hologramOrb':
        this.renderHologramOrb(ctx, canvas, p1Index, p2Index, midX, midY, handDist, intensity);
        break;

      case 'generativeFlower':
        this.renderGenerativeFlower(ctx, canvas, hand1, hand2, p1Index, p2Index, intensity);
        break;

      case 'elasticWeb':
        this.renderElasticStringWeb(ctx, canvas, hand1, hand2, intensity);
        break;

      case 'liquidFabric':
        this.renderElasticFabric(ctx, video, canvas, hand1, hand2, p1Index, p2Index, intensity);
        break;

      case 'wavyPrism':
        this.renderWavyPrism(ctx, video, canvas, p1Index, p2Index, midX, midY, handDist, intensity);
        break;

      case 'videoTunnel':
        this.renderVideoTunnel(ctx, video, canvas, p1Index, p2Index, midX, midY, handDist, intensity);
        break;

      default:
        break;
    }
  }

  // 1. HYPER CUBE PORTAL WITH CHROMATIC ABERRATION
  renderHyperCubePortal(ctx, video, canvas, p1, p2, midX, midY, handDist, intensity) {
    const size = Math.max(130, handDist * 0.75);
    const half = size / 2;
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x) + Math.sin(this.time * 0.5) * 0.2;

    ctx.save();
    ctx.translate(midX, midY);
    ctx.rotate(angle);

    // Glowing Neon Outer Frame
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.shadowBlur = 25;
    ctx.shadowColor = '#ff007f';
    ctx.strokeRect(-half, -half, size, size);

    // Portal Window Clipping
    ctx.beginPath();
    ctx.rect(-half, -half, size, size);
    ctx.clip();

    // Chromatic Aberration RGB Shift Pass
    const shift = Math.floor(8 * intensity);

    // Red Channel
    ctx.save();
    ctx.rotate(this.time * 0.6);
    ctx.scale(1.25, 1.25);
    ctx.globalCompositeOperation = 'screen';
    ctx.filter = 'brightness(130%) contrast(150%)';
    ctx.drawImage(video, -canvas.width / 2 + shift, -canvas.height / 2, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(255, 0, 80, 0.3)';
    ctx.fillRect(-canvas.width, -canvas.height, canvas.width * 2, canvas.height * 2);
    ctx.restore();

    // Cyan Channel
    ctx.save();
    ctx.rotate(-this.time * 0.4);
    ctx.scale(1.2, 1.2);
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(video, -canvas.width / 2 - shift, -canvas.height / 2, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(0, 243, 255, 0.3)';
    ctx.fillRect(-canvas.width, -canvas.height, canvas.width * 2, canvas.height * 2);
    ctx.restore();

    // Inner Glass Grid Overlay
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    for (let i = -half; i <= half; i += size / 4) {
      ctx.beginPath();
      ctx.moveTo(i, -half); ctx.lineTo(i, half);
      ctx.moveTo(-half, i); ctx.lineTo(half, i);
      ctx.stroke();
    }

    ctx.restore();

    // Corner Vertex Anchors
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(midX - half, midY - half);
    ctx.moveTo(p2.x, p2.y); ctx.lineTo(midX + half, midY + half);
    ctx.stroke();
    ctx.restore();
  }

  // 2. CIRCULAR FISHEYE LENS PORTAL (Ref Image 2)
  renderLensPortal(ctx, video, canvas, p1, p2, midX, midY, handDist, intensity) {
    const radius = Math.max(90, (handDist / 2) * intensity);

    ctx.save();
    ctx.beginPath();
    ctx.arc(midX, midY, radius, 0, Math.PI * 2);
    ctx.clip();

    // Spherical fisheye magnification & hue shift
    ctx.save();
    ctx.translate(midX, midY);
    ctx.scale(2.0, 2.0);
    ctx.filter = `brightness(125%) contrast(145%) hue-rotate(${Math.floor(this.time * 50)}deg)`;
    ctx.drawImage(video, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
    ctx.restore();

    // Radial Glass Specular Ring
    const radGrad = ctx.createRadialGradient(midX, midY, radius * 0.4, midX, midY, radius);
    radGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    radGrad.addColorStop(0.85, 'rgba(0, 243, 255, 0.25)');
    radGrad.addColorStop(1, 'rgba(255, 255, 255, 0.6)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(midX - radius, midY - radius, radius * 2, radius * 2);

    ctx.restore();

    // Outer Specular Rim
    ctx.save();
    ctx.beginPath();
    ctx.arc(midX, midY, radius, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.shadowBlur = 30;
    ctx.shadowColor = '#00f3ff';
    ctx.stroke();
    ctx.restore();
  }

  // 3. GENERATIVE ORGANIC BLOOMING FLOWER (Ref Image 3)
  renderGenerativeFlower(ctx, canvas, hand1, hand2, p1, p2, intensity) {
    const w = canvas.width;
    const h = canvas.height;

    const bloomVal = Math.min(1.0, Math.max(0.1, 1.0 - hand1[8].y));
    const growVal = hand2 ? Math.min(1.0, Math.max(0.1, 1.0 - hand2[8].y)) : 0.85;

    const flowerX = w * 0.25;
    const flowerBaseY = h * 0.95;
    const stemH = (h * 0.55) * growVal;
    const windSway = Math.sin(this.time * 1.5) * 25;
    const flowerTopY = flowerBaseY - stemH;

    ctx.save();
    // Smooth Organic Stem
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#00ff66';
    ctx.shadowBlur = 18;
    ctx.shadowColor = '#00ff66';

    ctx.beginPath();
    ctx.moveTo(flowerX, flowerBaseY);
    ctx.quadraticCurveTo(flowerX + windSway, flowerBaseY - stemH / 2, flowerX + windSway * 1.2, flowerTopY);
    ctx.stroke();

    // Leaves
    for (let l = 1; l <= 3; l++) {
      const ly = flowerBaseY - (stemH * 0.25 * l);
      const lx = flowerX + (windSway * 0.25 * l);
      ctx.fillStyle = '#00ff66';
      ctx.beginPath();
      ctx.ellipse(lx + (l % 2 === 0 ? 32 : -32), ly, 28 * growVal, 12 * growVal, (l % 2 === 0 ? 0.4 : -0.4), 0, Math.PI * 2);
      ctx.fill();
    }

    // Blooming Petals Layering
    const topX = flowerX + windSway * 1.2;
    const numPetals = 10;
    const petalR = 55 * bloomVal * intensity;

    ctx.save();
    ctx.translate(topX, flowerTopY);
    ctx.rotate(this.time * 0.15);

    for (let i = 0; i < numPetals; i++) {
      const angle = (i / numPetals) * Math.PI * 2;
      ctx.save();
      ctx.rotate(angle);

      // Gradient Petal
      const petalGrad = ctx.createLinearGradient(0, 0, 0, -petalR);
      petalGrad.addColorStop(0, '#ff007f');
      petalGrad.addColorStop(0.6, '#ff66b2');
      petalGrad.addColorStop(1, '#ffffff');

      ctx.fillStyle = petalGrad;
      ctx.shadowBlur = 22;
      ctx.shadowColor = '#ff007f';

      ctx.beginPath();
      ctx.ellipse(0, -petalR * 0.8, petalR * 0.5, petalR, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Glowing Pollen Center
    ctx.beginPath();
    ctx.arc(0, 0, 20 * bloomVal, 0, Math.PI * 2);
    ctx.fillStyle = '#ffee00';
    ctx.shadowBlur = 25;
    ctx.shadowColor = '#ffee00';
    ctx.fill();

    // Pollen Particles
    for (let p = 0; p < 6; p++) {
      const pa = (p / 6) * Math.PI * 2 + this.time;
      const pd = 30 * bloomVal;
      ctx.beginPath();
      ctx.arc(Math.cos(pa) * pd, Math.sin(pa) * pd, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    ctx.restore();
    ctx.restore();

    // TouchDesigner Parameter Floating Badges
    ctx.save();
    this.renderHandBadge(ctx, p1.x, p1.y - 25, `🌸 Left Hand: Bloom (${Math.round(bloomVal * 100)}%)`);
    if (hand2) {
      this.renderHandBadge(ctx, p2.x, p2.y - 25, `🌱 Right Hand: Grow (${Math.round(growVal * 100)}%)`);
    }
    ctx.restore();
  }

  renderHandBadge(ctx, x, y, text) {
    ctx.font = '600 12px "Outfit", sans-serif';
    const textW = ctx.measureText(text).width;

    ctx.fillStyle = 'rgba(10, 13, 26, 0.88)';
    ctx.strokeStyle = '#ff007f';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.roundRect(x - textW / 2 - 12, y - 13, textW + 24, 26, 13);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  // 4. ELASTIC STRING WEB ART WITH TENSILE VIBRATION
  renderElasticStringWeb(ctx, canvas, hand1, hand2, intensity) {
    if (!hand1) return;
    const w = canvas.width;
    const h = canvas.height;

    const getPt = (pt) => ({ x: (1 - pt.x) * w, y: pt.y * h });
    const pts1 = hand1.map(getPt);
    const pts2 = hand2 ? hand2.map(getPt) : pts1;

    ctx.save();
    let stringCount = 0;

    for (let i = 0; i < 21; i++) {
      const pA = pts1[i];
      const startJ = hand2 ? 0 : i + 1;

      for (let j = startJ; j < 21; j++) {
        const pB = pts2[j];
        const dist = Math.hypot(pB.x - pA.x, pB.y - pA.y);

        if (dist < 480) {
          stringCount++;
          const alpha = Math.max(0.12, 1 - dist / 480);
          const vib = Math.sin(this.time * 10 + i) * (dist / 100);

          ctx.lineWidth = Math.max(0.8, 3.0 * alpha * intensity);
          ctx.strokeStyle = `hsla(${(i * 17 + j * 17 + this.time * 25) % 360}, 100%, 75%, ${alpha})`;
          ctx.shadowBlur = 8 * alpha;
          ctx.shadowColor = ctx.strokeStyle;

          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.quadraticCurveTo((pA.x + pB.x) / 2 + vib, (pA.y + pB.y) / 2 + vib, pB.x, pB.y);
          ctx.stroke();
        }
      }
    }

    // Sparking Joint Nodes
    pts1.concat(hand2 ? pts2 : []).forEach(pt => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = 14;
      ctx.shadowColor = '#00f3ff';
      ctx.fill();
    });

    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.textAlign = 'center';
    ctx.fillText(`${stringCount} ELASTIC STRINGS ACTIVE - STRETCH TO SNAP`, w / 2, h - 25);

    ctx.restore();
  }

  // HOLOGRAM ORB
  renderHologramOrb(ctx, canvas, p1, p2, midX, midY, handDist, intensity) {
    this.hideAll3D();
    this.orbMesh.visible = true;
    this.coreMesh.visible = true;

    this.orbMesh.rotation.x += 0.02;
    this.orbMesh.rotation.y += 0.03;
    this.coreMesh.rotation.x -= 0.04;
    this.coreMesh.rotation.y -= 0.02;

    const scale = Math.max(0.5, (handDist / 200) * intensity);
    this.orbMesh.scale.set(scale, scale, scale);
    this.coreMesh.scale.set(scale * 0.5, scale * 0.5, scale * 0.5);

    this.renderer.render(this.scene, this.camera);

    ctx.save();
    ctx.shadowBlur = 25;
    ctx.shadowColor = '#00f3ff';
    const orbSize = 250 * scale;
    ctx.drawImage(this.renderer.domElement, midX - orbSize / 2, midY - orbSize / 2, orbSize, orbSize);
    ctx.restore();
  }

  // ELASTIC FABRIC
  renderElasticFabric(ctx, video, canvas, hand1, hand2, p1, p2, intensity) {
    const w = canvas.width;
    const h = canvas.height;

    const ptA = p1;
    const ptB = { x: (1 - hand1[4].x) * w, y: hand1[4].y * h };
    const ptC = hand2 ? { x: (1 - hand2[4].x) * w, y: hand2[4].y * h } : { x: p1.x - 100, y: p1.y + 150 };
    const ptD = p2;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ptA.x, ptA.y);
    ctx.lineTo(ptB.x, ptB.y);
    ctx.lineTo(ptC.x, ptC.y);
    ctx.lineTo(ptD.x, ptD.y);
    ctx.closePath();

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#00ff66';
    ctx.stroke();
    ctx.clip();

    ctx.filter = `contrast(140%) saturate(180%) hue-rotate(${Math.floor(this.time * 60)}deg)`;
    ctx.drawImage(video, 0, 0, w, h);

    const grad = ctx.createLinearGradient(ptA.x, ptA.y, ptC.x, ptC.y);
    grad.addColorStop(0, 'rgba(0, 243, 255, 0.4)');
    grad.addColorStop(0.5, 'rgba(255, 0, 127, 0.4)');
    grad.addColorStop(1, 'rgba(0, 255, 102, 0.4)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  // WAVY PRISM
  renderWavyPrism(ctx, video, canvas, p1, p2, midX, midY, handDist, intensity) {
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const height = 80 * intensity;
    const numSlices = 30;

    ctx.save();
    ctx.translate(p1.x, p1.y);
    ctx.rotate(angle);

    for (let i = 0; i < numSlices; i++) {
      const t = i / numSlices;
      const x = t * handDist;
      const waveY = Math.sin(t * Math.PI * 4 + this.time * 3) * 20 * intensity;
      const sliceW = handDist / numSlices + 2;

      ctx.save();
      ctx.translate(x, waveY);

      ctx.beginPath();
      ctx.rect(0, -height / 2, sliceW, height);
      ctx.clip();

      ctx.filter = `hue-rotate(${i * 12}deg) brightness(120%)`;
      ctx.drawImage(video, -x - p1.x, -p1.y, canvas.width, canvas.height);

      ctx.lineWidth = 2;
      ctx.strokeStyle = i % 2 === 0 ? '#00f3ff' : '#ff007f';
      ctx.strokeRect(0, -height / 2, sliceW, height);

      ctx.restore();
    }
    ctx.restore();
  }

  // VIDEO TUNNEL
  renderVideoTunnel(ctx, video, canvas, p1, p2, midX, midY, handDist, intensity) {
    const numLayers = 16;
    const dx = (p2.x - p1.x) / numLayers;
    const dy = (p2.y - p1.y) / numLayers;

    ctx.save();
    for (let i = numLayers; i >= 0; i--) {
      const x = p1.x + dx * i;
      const y = p1.y + dy * i;
      const scale = 0.15 + (i / numLayers) * 0.35 * intensity;
      const cardW = 160 * scale;
      const cardH = 100 * scale;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(this.time + i * 0.2) * 0.3);

      ctx.lineWidth = 2;
      ctx.strokeStyle = `hsl(${(i * 20 + this.time * 50) % 360}, 100%, 60%)`;
      ctx.strokeRect(-cardW / 2, -cardH / 2, cardW, cardH);

      ctx.beginPath();
      ctx.rect(-cardW / 2, -cardH / 2, cardW, cardH);
      ctx.clip();

      ctx.drawImage(video, -canvas.width * scale * 0.5, -canvas.height * scale * 0.5, canvas.width * scale, canvas.height * scale);

      ctx.restore();
    }
    ctx.restore();
  }

  getSpatialModesList() {
    return [
      { id: 'cubePortal', name: 'Hyper Cube', emoji: '📦', description: '3D Chromatic Warp Box' },
      { id: 'airDraw', name: 'Air Draw', emoji: '🖊️', description: 'Mid-Air Neon Calligraphy' },
      { id: 'lensPortal', name: 'Fisheye Lens', emoji: '🔮', description: 'Spherical Magnifying Lens' },
      { id: 'generativeFlower', name: 'Generative Plant', emoji: '🌸', description: 'Organic Blooming Flower' },
      { id: 'elasticWeb', name: 'String Web Art', emoji: '🕸️', description: 'Elastic Neon Laser Web' },
      { id: 'hologramOrb', name: 'Hologram Orb', emoji: '🌟', description: 'Laser Beams & Star Orb' },
      { id: 'liquidFabric', name: 'Liquid Fabric', emoji: '🌊', description: 'Elastic Mesh Tarp' },
      { id: 'wavyPrism', name: 'Wavy Prism', emoji: '🌀', description: 'Undulating Wave Prism' },
      { id: 'videoTunnel', name: 'Dimension Rift', emoji: '🪞', description: 'Cascading Video Tunnel' },
      { id: 'none', name: 'Off', emoji: '🚫', description: 'Disable Spatial FX' }
    ];
  }
}
