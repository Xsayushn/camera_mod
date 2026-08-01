/**
 * Extensible Hand Gesture Classifier Engine
 * Designed to easily support registering custom hand gestures in the future.
 */

// Landmark indexes
export const LANDMARKS = {
  WRIST: 0,
  THUMB_CMC: 1, THUMB_MCP: 2, THUMB_IP: 3, THUMB_TIP: 4,
  INDEX_MCP: 5, INDEX_PIP: 6, INDEX_DIP: 7, INDEX_TIP: 8,
  MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_DIP: 11, MIDDLE_TIP: 12,
  RING_MCP: 13, RING_PIP: 14, RING_DIP: 15, RING_TIP: 16,
  PINKY_MCP: 17, PINKY_PIP: 18, PINKY_DIP: 19, PINKY_TIP: 20
};

// Euclidean distance between 2 points (2D or 3D)
export function distance(p1, p2) {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  const dz = (p1.z || 0) - (p2.z || 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export class GestureDetector {
  constructor() {
    this.gestureRegistry = new Map();
    this.currentGesture = 'NONE';
    this.gestureConfidence = 0;
    this.pinchFactor = 1.0; // Dynamic intensity factor [0.1 to 1.5]
    this.holdTimer = null;
    this.holdProgress = 0; // 0 to 1
    this.activeConfirmedGesture = 'NONE';
    this.registerDefaultGestures();
  }

  /**
   * Register a new gesture definition for future expansion
   * @param {string} name - Unique gesture ID
   * @param {Function} evaluator - Function (landmarks, metrics) => boolean | number
   * @param {Object} meta - Display label, emoji, target filter, description
   */
  registerGesture(name, evaluator, meta = {}) {
    this.gestureRegistry.set(name, {
      evaluator,
      meta: {
        label: meta.label || name,
        emoji: meta.emoji || '✋',
        filter: meta.filter || null,
        description: meta.description || '',
        ...meta
      }
    });
  }

  registerDefaultGestures() {
    // 1. OPEN PALM (🖐️) -> Reset / Normal filter
    this.registerGesture('OPEN_PALM', (lm, metrics) => {
      const { extendedFingers, isPinch } = metrics;
      return extendedFingers.count >= 4 && !isPinch;
    }, {
      label: 'Open Palm',
      emoji: '🖐️',
      filter: 'normal',
      description: 'Reset or Original Filter'
    });

    // 2. PEACE SIGN (✌️) -> Vintage Sepia Filter
    this.registerGesture('PEACE', (lm, metrics) => {
      const { extendedFingers } = metrics;
      return extendedFingers.index && extendedFingers.middle &&
        !extendedFingers.ring && !extendedFingers.pinky;
    }, {
      label: 'Peace Sign',
      emoji: '✌️',
      filter: 'vintage',
      description: 'Vintage Sepia & Film Grain'
    });

    // 3. THUMBS UP (👍) -> Cyberpunk Neon Filter
    this.registerGesture('THUMBS_UP', (lm, metrics) => {
      const { extendedFingers, handScale } = metrics;
      const thumbTip = lm[LANDMARKS.THUMB_TIP];
      const thumbMcp = lm[LANDMARKS.THUMB_MCP];
      const indexMcp = lm[LANDMARKS.INDEX_MCP];

      const isThumbPointingUp = thumbTip.y < thumbMcp.y && thumbTip.y < indexMcp.y;
      const fingersCurled = !extendedFingers.index && !extendedFingers.middle &&
        !extendedFingers.ring && !extendedFingers.pinky;

      return isThumbPointingUp && fingersCurled;
    }, {
      label: 'Thumbs Up',
      emoji: '👍',
      filter: 'cyberpunk',
      description: 'Cyberpunk Neon Glow'
    });

    // 4. FIST (✊) -> Matrix Code Rain Filter
    this.registerGesture('FIST', (lm, metrics) => {
      const { extendedFingers } = metrics;
      return extendedFingers.count === 0;
    }, {
      label: 'Closed Fist',
      emoji: '✊',
      filter: 'matrix',
      description: 'Digital Matrix Rain'
    });

    // 5. POINTING (👉) -> Thermal Heatmap Vision
    this.registerGesture('POINTING', (lm, metrics) => {
      const { extendedFingers, isPinch } = metrics;
      return extendedFingers.index && !extendedFingers.middle &&
        !extendedFingers.ring && !extendedFingers.pinky && !isPinch;
    }, {
      label: 'Index Point',
      emoji: '👉',
      filter: 'thermal',
      description: 'Thermal Heatmap Vision'
    });

    // 6. ROCK ON (🤟) -> Holographic Glitch FX
    this.registerGesture('ROCK', (lm, metrics) => {
      const { extendedFingers } = metrics;
      return extendedFingers.index && extendedFingers.pinky &&
        !extendedFingers.middle && !extendedFingers.ring;
    }, {
      label: 'Rock Sign',
      emoji: '🤟',
      filter: 'hologram',
      description: 'Holographic RGB Glitch'
    });

    // 7. OK SIGN (👌) -> Shutter Photo Countdown Trigger
    this.registerGesture('OK_SIGN', (lm, metrics) => {
      const { isPinch, extendedFingers } = metrics;
      return isPinch && (extendedFingers.middle || extendedFingers.ring || extendedFingers.pinky);
    }, {
      label: 'OK Gesture',
      emoji: '👌',
      action: 'SNAPSHOT',
      description: 'Trigger Photo Shutter'
    });
  }

  detect(landmarks) {
    if (!landmarks || landmarks.length < 21) {
      this.currentGesture = 'NONE';
      this.gestureConfidence = 0;
      return null;
    }

    const wrist = landmarks[LANDMARKS.WRIST];
    const indexMcp = landmarks[LANDMARKS.INDEX_MCP];
    const handScale = distance(wrist, indexMcp) || 0.1;

    // Check finger extensions (tip vs pip/mcp distance from wrist)
    const checkFingerExtended = (tipIdx, pipIdx, mcpIdx) => {
      const dTip = distance(landmarks[tipIdx], wrist);
      const dPip = distance(landmarks[pipIdx], wrist);
      return dTip > dPip;
    };

    const thumbTip = landmarks[LANDMARKS.THUMB_TIP];
    const thumbIp = landmarks[LANDMARKS.THUMB_IP];
    const pinkyMcp = landmarks[LANDMARKS.PINKY_MCP];
    const dThumbTipPinky = distance(thumbTip, pinkyMcp);
    const dThumbIpPinky = distance(thumbIp, pinkyMcp);
    const thumbExtended = dThumbTipPinky > dThumbIpPinky;

    const extendedFingers = {
      thumb: thumbExtended,
      index: checkFingerExtended(LANDMARKS.INDEX_TIP, LANDMARKS.INDEX_PIP, LANDMARKS.INDEX_MCP),
      middle: checkFingerExtended(LANDMARKS.MIDDLE_TIP, LANDMARKS.MIDDLE_PIP, LANDMARKS.MIDDLE_MCP),
      ring: checkFingerExtended(LANDMARKS.RING_TIP, LANDMARKS.RING_PIP, LANDMARKS.RING_MCP),
      pinky: checkFingerExtended(LANDMARKS.PINKY_TIP, LANDMARKS.PINKY_PIP, LANDMARKS.PINKY_MCP),
    };
    extendedFingers.count = (extendedFingers.index ? 1 : 0) +
      (extendedFingers.middle ? 1 : 0) +
      (extendedFingers.ring ? 1 : 0) +
      (extendedFingers.pinky ? 1 : 0) +
      (extendedFingers.thumb ? 1 : 0);

    // Calculate pinch (Thumb Tip 4 to Index Tip 8)
    const pinchDist = distance(landmarks[LANDMARKS.THUMB_TIP], landmarks[LANDMARKS.INDEX_TIP]);
    const normalizedPinch = pinchDist / handScale;
    const isPinch = normalizedPinch < 0.45;

    // Dynamic Pinch Intensity Factor [0.2 - 2.0]
    if (isPinch && extendedFingers.index) {
      this.pinchFactor = Math.min(2.0, Math.max(0.2, normalizedPinch * 3.0));
    }

    const metrics = {
      extendedFingers,
      isPinch,
      handScale,
      normalizedPinch
    };

    // Evaluate registered gestures
    let detectedName = 'NONE';
    let matchedMeta = null;

    for (const [name, entry] of this.gestureRegistry.entries()) {
      if (entry.evaluator(landmarks, metrics)) {
        detectedName = name;
        matchedMeta = entry.meta;
        break;
      }
    }

    this.currentGesture = detectedName;

    return {
      gesture: detectedName,
      meta: matchedMeta,
      pinchFactor: this.pinchFactor,
      metrics
    };
  }

  getRegisteredGesturesList() {
    const list = [];
    for (const [key, value] of this.gestureRegistry.entries()) {
      list.push({
        id: key,
        ...value.meta
      });
    }
    return list;
  }
}
