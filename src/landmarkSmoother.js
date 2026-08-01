/**
 * Exponential Moving Average (EMA) Low-Pass Landmark Smoother
 * Eliminates MediaPipe hand landmark jitter & noise for silky-smooth 60 FPS motion.
 */
export class LandmarkSmoother {
  constructor(alpha = 0.4) {
    this.alpha = alpha; // Smoothing factor (0.1 = super smooth, 0.9 = responsive)
    this.prevHands = [];
  }

  smooth(multiHandLandmarks) {
    if (!multiHandLandmarks || multiHandLandmarks.length === 0) {
      this.prevHands = [];
      return [];
    }

    const smoothedHands = multiHandLandmarks.map((hand, handIdx) => {
      const prevHand = this.prevHands[handIdx];

      if (!prevHand || prevHand.length !== hand.length) {
        return hand.map(pt => ({ ...pt }));
      }

      return hand.map((pt, i) => {
        const prev = prevHand[i];
        return {
          x: this.alpha * pt.x + (1 - this.alpha) * prev.x,
          y: this.alpha * pt.y + (1 - this.alpha) * prev.y,
          z: this.alpha * (pt.z || 0) + (1 - this.alpha) * (prev.z || 0)
        };
      });
    });

    this.prevHands = smoothedHands.map(hand => hand.map(pt => ({ ...pt })));
    return smoothedHands;
  }
}
