/**
 * Camera Stream Manager supporting mobile front/rear camera flipping & desktop webcams
 */
export class CameraManager {
  constructor(videoElement) {
    this.video = videoElement;
    this.stream = null;
    this.facingMode = 'user'; // 'user' (front) or 'environment' (back)
    this.devices = [];
    this.currentDeviceId = null;
    this.isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  }

  async getDevices() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.devices = devices.filter(d => d.kind === 'videoinput');
      return this.devices;
    } catch (err) {
      console.warn('Could not list media devices:', err);
      return [];
    }
  }

  async startStream(facingMode = this.facingMode, deviceId = null) {
    this.stopStream();
    this.facingMode = facingMode;

    const constraints = {
      audio: false,
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: deviceId ? undefined : { ideal: this.facingMode }
      }
    };

    if (deviceId) {
      constraints.video.deviceId = { exact: deviceId };
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.video.srcObject = this.stream;
      await new Promise(resolve => {
        this.video.onloadedmetadata = () => {
          this.video.play();
          resolve();
        };
      });
      await this.getDevices();
      return true;
    } catch (err) {
      console.error('Camera stream error:', err);
      // Fallback to basic video constraints
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        this.video.srcObject = this.stream;
        await this.video.play();
        return true;
      } catch (fallbackErr) {
        console.error('Fallback camera error:', fallbackErr);
        throw fallbackErr;
      }
    }
  }

  toggleCameraFacing() {
    const newFacing = this.facingMode === 'user' ? 'environment' : 'user';
    return this.startStream(newFacing);
  }

  stopStream() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
  }
}
