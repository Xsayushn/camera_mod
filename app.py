import cv2
import numpy as np
import math
import time
import os
import pygame
from cvzone.HandTrackingModule import HandDetector

# Initialize Pygame Audio for synthesized shutter sound
pygame.mixer.init()

def create_shutter_sound():
    try:
        sample_rate = 44100
        duration = 0.15
        n_samples = int(sample_rate * duration)
        buf = np.random.uniform(-0.5, 0.5, n_samples)
        envelope = np.exp(-np.linspace(0, 10, n_samples))
        audio = (buf * envelope * 32767).astype(np.int16)
        sound = pygame.sndarray.make_sound(np.column_stack((audio, audio)))
        return sound
    except Exception as e:
        print("Audio note:", e)
        return None

shutter_sound = create_shutter_sound()

# Ensure snapshots folder exists
OS_SNAPSHOT_DIR = os.path.join(os.getcwd(), "snapshots")
os.makedirs(OS_SNAPSHOT_DIR, exist_ok=True)


# ==============================================================================
# 1. TEMPORAL LANDMARK SMOOTHER (EMA LOW-PASS FILTER)
# ==============================================================================
class LandmarkSmoother:
    def __init__(self, alpha=0.4):
        self.alpha = alpha
        self.prev_hands = []

    def smooth(self, hands):
        if not hands:
            self.prev_hands = []
            return []

        smoothed_hands = []
        for idx, hand in enumerate(hands):
            lm_list = hand["lmList"]
            prev_lm = self.prev_hands[idx] if idx < len(self.prev_hands) else None
            smoothed_pts = []

            for i, pt in enumerate(lm_list):
                x, y, z = pt[0], pt[1], pt[2] if len(pt) > 2 else 0
                if prev_lm and i < len(prev_lm):
                    sm_x = int(self.alpha * x + (1 - self.alpha) * prev_lm[i][0])
                    sm_y = int(self.alpha * y + (1 - self.alpha) * prev_lm[i][1])
                    sm_z = int(self.alpha * z + (1 - self.alpha) * prev_lm[i][2])
                else:
                    sm_x, sm_y, sm_z = x, y, z

                smoothed_pts.append((sm_x, sm_y, sm_z))

            hand_copy = dict(hand)
            hand_copy["lmList"] = smoothed_pts
            smoothed_hands.append(hand_copy)

        self.prev_hands = [h["lmList"] for h in smoothed_hands]
        return smoothed_hands


# ==============================================================================
# 2. GESTURE DETECTOR ENGINE
# ==============================================================================
class GestureDetector:
    def __init__(self):
        self.current_gesture = "NONE"
        self.pinch_factor = 1.0

    def dist(self, p1, p2):
        return math.hypot(p1[0] - p2[0], p1[1] - p2[1])

    def detect(self, hand):
        if not hand or "lmList" not in hand:
            return "NONE", {}

        lm = hand["lmList"]
        wrist = lm[0]
        index_mcp = lm[5]
        hand_scale = self.dist(wrist, index_mcp) or 10.0

        def is_ext(tip_idx, pip_idx):
            return self.dist(lm[tip_idx], wrist) > self.dist(lm[pip_idx], wrist)

        ext_thumb = self.dist(lm[4], lm[17]) > self.dist(lm[3], lm[17])
        ext_index = is_ext(8, 6)
        ext_middle = is_ext(12, 10)
        ext_ring = is_ext(16, 14)
        ext_pinky = is_ext(20, 18)

        count = sum([ext_thumb, ext_index, ext_middle, ext_ring, ext_pinky])
        pinch_dist = self.dist(lm[4], lm[8]) / hand_scale
        is_pinch = pinch_dist < 0.45

        if is_pinch:
            self.pinch_factor = min(2.0, max(0.2, pinch_dist * 3.0))

        if count >= 4 and not is_pinch:
            return "OPEN_PALM", {"label": "Open Palm", "emoji": "🖐️", "action": "Reset Filter"}
        elif ext_index and ext_middle and not ext_ring and not ext_pinky:
            return "PEACE", {"label": "Peace Sign", "emoji": "✌️", "action": "Vintage Sepia"}
        elif lm[4][1] < lm[2][1] and not ext_index and not ext_middle and not ext_ring and not ext_pinky:
            return "THUMBS_UP", {"label": "Thumbs Up", "emoji": "👍", "action": "Cyberpunk Neon"}
        elif count == 0:
            return "FIST", {"label": "Closed Fist", "emoji": "✊", "action": "Matrix Rain"}
        elif ext_index and not ext_middle and not ext_ring and not ext_pinky and not is_pinch:
            return "POINTING", {"label": "Index Point", "emoji": "👉", "action": "Air Draw / Thermal"}
        elif is_pinch and (ext_middle or ext_ring or ext_pinky):
            return "OK_SIGN", {"label": "OK Gesture", "emoji": "👌", "action": "Take Snapshot"}

        return "NONE", {}


# ==============================================================================
# 3. NEON AIR DRAWING ENGINE (MID-AIR CALLIGRAPHY)
# ==============================================================================
class AirDrawEngine:
    def __init__(self):
        self.enabled = False
        self.color_bgr = (255, 243, 0) # Cyan BGR
        self.brush_size = 8
        self.current_stroke = []
        self.strokes = []
        self.canvas_layer = None

    def process(self, img, index_tip_pt, is_pointing):
        h, w, _ = img.shape
        if self.canvas_layer is None or self.canvas_layer.shape[:2] != (h, w):
            self.canvas_layer = np.zeros((h, w, 3), dtype=np.uint8)

        if not self.enabled or not index_tip_pt or not is_pointing:
            if len(self.current_stroke) > 0:
                self.strokes.append(list(self.current_stroke))
                self.current_stroke = []
            return

        cx, cy = index_tip_pt[0], index_tip_pt[1]

        if len(self.current_stroke) == 0:
            self.current_stroke.append((cx, cy))
        else:
            prev_x, prev_y = self.current_stroke[-1]
            dist = math.hypot(cx - prev_x, cy - prev_y)
            if dist > 3:
                self.current_stroke.append((cx, cy))
                cv2.line(self.canvas_layer, (prev_x, prev_y), (cx, cy), self.color_bgr, self.brush_size + 4)
                cv2.line(self.canvas_layer, (prev_x, prev_y), (cx, cy), (255, 255, 255), max(2, int(self.brush_size * 0.4)))

    def draw(self, img):
        if self.canvas_layer is not None:
            glow = cv2.GaussianBlur(self.canvas_layer, (15, 15), 0)
            cv2.addWeighted(img, 1.0, glow, 0.8, 0, img)
            cv2.addWeighted(img, 1.0, self.canvas_layer, 0.9, 0, img)

    def clear(self):
        if self.canvas_layer is not None:
            self.canvas_layer.fill(0)
        self.strokes = []
        self.current_stroke = []


# ==============================================================================
# 4. SPATIAL 3D HAND FX ENGINE (TOUCHDESIGNER VISUAL ART)
# ==============================================================================
class SpatialFxEngine:
    def __init__(self):
        self.active_mode = "cubePortal" # cubePortal, lensPortal, generativeFlower, elasticWeb, hologramOrb, none
        self.time = 0

    def render(self, img, hands, intensity=1.0):
        if not hands or len(hands) == 0:
            return

        self.time += 0.05
        h, w, _ = img.shape

        hand1 = hands[0]
        hand2 = hands[1] if len(hands) > 1 else None

        lm1 = hand1["lmList"]
        lm2 = hand2["lmList"] if hand2 else lm1

        p1_idx = (lm1[8][0], lm1[8][1])
        p1_wrist = (lm1[0][0], lm1[0][1])

        p2_idx = (lm2[8][0], lm2[8][1]) if hand2 else p1_wrist
        mid_x = (p1_idx[0] + p2_idx[0]) // 2
        mid_y = (p1_idx[1] + p2_idx[1]) // 2
        hand_dist = int(math.hypot(p2_idx[0] - p1_idx[0], p2_idx[1] - p1_idx[1]))

        # Laser String between hands
        if hand2 or self.active_mode not in ["none", "elasticWeb"]:
            cv2.line(img, p1_idx, p2_idx, (255, 255, 255), 2)
            cv2.line(img, p1_idx, p2_idx, (255, 243, 0), 4)

        if self.active_mode == "cubePortal":
            self.render_cube_portal(img, p1_idx, p2_idx, mid_x, mid_y, hand_dist, intensity)
        elif self.active_mode == "lensPortal":
            self.render_lens_portal(img, mid_x, mid_y, hand_dist, intensity)
        elif self.active_mode == "generativeFlower":
            self.render_generative_flower(img, lm1, lm2, p1_idx, p2_idx, intensity)
        elif self.active_mode == "elasticWeb":
            self.render_elastic_web(img, lm1, lm2 if hand2 else None, intensity)
        elif self.active_mode == "hologramOrb":
            self.render_hologram_orb(img, mid_x, mid_y, hand_dist, intensity)

    # 1. HYPER CUBE PORTAL WITH CHROMATIC RGB ABERRATION (Ref Image 1)
    def render_cube_portal(self, img, p1, p2, mid_x, mid_y, hand_dist, intensity):
        h, w, _ = img.shape
        size = max(130, int(hand_dist * 0.75))
        half = size // 2

        x1, y1 = max(0, mid_x - half), max(0, mid_y - half)
        x2, y2 = min(w, mid_x + half), min(h, mid_y + half)

        if x2 > x1 and y2 > y1:
            roi = img[y1:y2, x1:x2].copy()

            # Chromatic RGB shift
            shift = int(8 * intensity)
            b, g, r = cv2.split(roi)
            b_shifted = np.roll(b, shift, axis=1)
            r_shifted = np.roll(r, -shift, axis=1)
            roi_chroma = cv2.merge([b_shifted, g, r_shifted])

            roi_inv = cv2.bitwise_not(roi_chroma)
            img[y1:y2, x1:x2] = cv2.addWeighted(roi, 0.3, roi_inv, 0.7, 0)

            cv2.rectangle(img, (x1, y1), (x2, y2), (255, 255, 255), 3)
            cv2.rectangle(img, (x1 + 4, y1 + 4), (x2 - 4, y2 - 4), (255, 0, 127), 2)

            cv2.line(img, p1, (x1, y1), (255, 255, 255), 2)
            cv2.line(img, p2, (x2, y2), (255, 255, 255), 2)

    # 2. CIRCULAR FISHEYE LENS PORTAL (Ref Image 2)
    def render_lens_portal(self, img, mid_x, mid_y, hand_dist, intensity):
        h, w, _ = img.shape
        radius = max(90, int((hand_dist / 2) * intensity))

        mask = np.zeros((h, w), dtype=np.uint8)
        cv2.circle(mask, (mid_x, mid_y), radius, 255, -1)

        img_lens = cv2.resize(img, (0, 0), fx=1.6, fy=1.6)
        lh, lw, _ = img_lens.shape
        crop_x = max(0, min(lw - w, int(mid_x * 0.6)))
        crop_y = max(0, min(lh - h, int(mid_y * 0.6)))
        img_lens_cropped = img_lens[crop_y:crop_y+h, crop_x:crop_x+w]

        if img_lens_cropped.shape[:2] == (h, w):
            img_lens_hsv = cv2.cvtColor(img_lens_cropped, cv2.COLOR_BGR2HSV)
            img_lens_hsv[:, :, 0] = (img_lens_hsv[:, :, 0] + 40) % 180
            img_lens_warped = cv2.cvtColor(img_lens_hsv, cv2.COLOR_HSV2BGR)

            img[mask == 255] = img_lens_warped[mask == 255]

        cv2.circle(img, (mid_x, mid_y), radius, (255, 255, 255), 4)
        cv2.circle(img, (mid_x, mid_y), radius, (255, 243, 0), 2)

    # 3. GENERATIVE BLOOMING PLANT (Ref Image 3)
    def render_generative_flower(self, img, lm1, lm2, p1, p2, intensity):
        h, w, _ = img.shape
        bloom_val = min(1.0, max(0.1, 1.0 - (lm1[8][1] / h)))
        grow_val = min(1.0, max(0.1, 1.0 - (lm2[8][1] / h))) if lm2 else 0.85

        flower_x = int(w * 0.22)
        flower_base_y = int(h * 0.95)
        stem_h = int((h * 0.55) * grow_val)
        wind_sway = int(math.sin(self.time * 1.5) * 25)
        flower_top_y = flower_base_y - stem_h

        cv2.line(img, (flower_x, flower_base_y), (flower_x + wind_sway, flower_top_y), (0, 255, 102), 8)

        top_x = flower_x + wind_sway
        num_petals = 8
        petal_r = int(50 * bloom_val * intensity)

        for i in range(num_petals):
            angle = (i / num_petals) * math.pi * 2 + self.time * 0.2
            px = int(top_x + math.cos(angle) * petal_r)
            py = int(flower_top_y + math.sin(angle) * petal_r)
            cv2.circle(img, (px, py), int(petal_r * 0.5), (127, 0, 255), -1)
            cv2.circle(img, (px, py), int(petal_r * 0.5), (255, 255, 255), 2)

        cv2.circle(img, (top_x, flower_top_y), int(18 * bloom_val), (0, 238, 255), -1)

        self.draw_chip(img, p1[0], p1[1] - 25, f"Left Hand: Bloom ({int(bloom_val*100)}%)", (127, 0, 255))
        if lm2:
            self.draw_chip(img, p2[0], p2[1] - 25, f"Right Hand: Grow ({int(grow_val*100)}%)", (0, 255, 102))

    def draw_chip(self, img, x, y, text, color):
        cv2.rectangle(img, (x - 100, y - 15), (x + 100, y + 15), (20, 20, 30), -1)
        cv2.rectangle(img, (x - 100, y - 15), (x + 100, y + 15), color, 2)
        cv2.putText(img, text, (x - 90, y + 5), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)

    # 4. ELASTIC STRING WEB ART (Ref Image 4)
    def render_elastic_web(self, img, lm1, lm2, intensity):
        h, w, _ = img.shape
        pts1 = [(pt[0], pt[1]) for pt in lm1]
        pts2 = [(pt[0], pt[1]) for pt in lm2] if lm2 else pts1

        string_count = 0
        for i in range(21):
            pA = pts1[i]
            start_j = 0 if lm2 else i + 1
            for j in range(start_j, 21):
                pB = pts2[j]
                dist = math.hypot(pB[0] - pA[0], pB[1] - pA[1])
                if dist < 450:
                    string_count += 1
                    cv2.line(img, pA, pB, (255, 243, 0), 1)

        for pt in pts1 + (pts2 if lm2 else []):
            cv2.circle(img, pt, 4, (255, 255, 255), -1)

        cv2.putText(img, f"{string_count} ELASTIC STRINGS ACTIVE - STRETCH TO SNAP", (w // 2 - 180, h - 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)

    # 5. HOLOGRAM STAR ORB
    def render_hologram_orb(self, img, mid_x, mid_y, hand_dist, intensity):
        radius = max(30, int((hand_dist / 3) * intensity))
        for r in range(radius, 5, -8):
            cv2.circle(img, (mid_x, mid_y), r, (255, 243, 0), 2)
            cv2.circle(img, (mid_x, mid_y), int(r * 0.7), (255, 0, 127), 1)


# ==============================================================================
# 5. MAIN NATIVE PYTHON DESKTOP APP LOOP
# ==============================================================================
def main():
    print("Initializing GestureCam Native Desktop Studio (cvzone + OpenCV)...")
    cap = cv2.VideoCapture(0)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)

    # cvzone HandDetector
    detector = HandDetector(maxHands=2, detectionCon=0.6, minTrackCon=0.6)

    smoother = LandmarkSmoother(alpha=0.35)
    gesture_detector = GestureDetector()
    air_draw_engine = AirDrawEngine()
    spatial_fx_engine = SpatialFxEngine()

    show_skeleton = True
    fps = 60
    prev_frame_time = time.time()

    cv2.namedWindow("GestureCam Studio - Native Desktop", cv2.WINDOW_NORMAL)
    cv2.resizeWindow("GestureCam Studio - Native Desktop", 1280, 720)

    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            break

        frame = cv2.flip(frame, 1)
        h, w, _ = frame.shape

        curr_time = time.time()
        fps = int(1.0 / (curr_time - prev_frame_time + 1e-5))
        prev_frame_time = curr_time

        # Find hands using cvzone
        hands, frame = detector.findHands(frame, draw=False)

        # Smooth Landmarks
        smoothed_hands = smoother.smooth(hands)

        gesture = "NONE"
        gesture_meta = {}
        if smoothed_hands:
            gesture, gesture_meta = gesture_detector.detect(smoothed_hands[0])

        is_pointing = gesture in ["POINTING", "OPEN_PALM"]
        air_draw_engine.enabled = (spatial_fx_engine.active_mode == "airDraw")
        if smoothed_hands:
            air_draw_engine.process(frame, smoothed_hands[0]["lmList"][8], is_pointing)

        air_draw_engine.draw(frame)

        if smoothed_hands:
            spatial_fx_engine.render(frame, smoothed_hands, gesture_detector.pinch_factor)

        # TouchDesigner Authentic Skeleton (Green Vectors + Red Joint Nodes)
        if show_skeleton and smoothed_hands:
            # Connections between landmarks
            connections = [
                (0,1),(1,2),(2,3),(3,4),
                (0,5),(5,6),(6,7),(7,8),
                (5,9),(9,10),(10,11),(11,12),
                (9,13),(13,14),(14,15),(15,16),
                (13,17),(17,18),(18,19),(19,20),(0,17)
            ]
            for hand in smoothed_hands:
                lm = hand["lmList"]
                for p1_i, p2_i in connections:
                    cv2.line(frame, (lm[p1_i][0], lm[p1_i][1]), (lm[p2_i][0], lm[p2_i][1]), (51, 255, 0), 3)

                for pt in lm:
                    cv2.circle(frame, (pt[0], pt[1]), 5, (0, 0, 255), -1)
                    cv2.circle(frame, (pt[0], pt[1]), 2, (255, 255, 255), -1)

        # TouchDesigner Studio Top-Left Parameter Box HUD
        cv2.rectangle(frame, (16, 16), (280, 80), (15, 15, 25), -1)
        cv2.rectangle(frame, (16, 16), (280, 80), (255, 243, 0), 1)
        cv2.putText(frame, f"FPS: {fps} (RTX 3060 Accelerated)", (26, 38), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 243, 0), 1)
        cv2.putText(frame, f"3D SPATIAL: {spatial_fx_engine.active_mode}", (26, 56), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
        cv2.putText(frame, f"GESTURE: {gesture} ({gesture_meta.get('label', '')})", (26, 72), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (0, 255, 102), 1)

        # Footer Keyboard Shortcut Instructions Bar
        cv2.rectangle(frame, (0, h - 35), (w, h), (10, 10, 20), -1)
        cv2.putText(frame, "[1-7] Change 3D Mode | [SPACE] Take Photo | [C] Clear Draw | [S] Toggle Skeleton | [ESC] Exit",
                    (20, h - 12), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (200, 200, 200), 1)

        cv2.imshow("GestureCam Studio - Native Desktop", frame)

        key = cv2.waitKey(1) & 0xFF
        if key == 27 or key == ord('q'):
            break
        elif key == ord('1'):
            spatial_fx_engine.active_mode = "cubePortal"
        elif key == ord('2'):
            spatial_fx_engine.active_mode = "airDraw"
        elif key == ord('3'):
            spatial_fx_engine.active_mode = "lensPortal"
        elif key == ord('4'):
            spatial_fx_engine.active_mode = "generativeFlower"
        elif key == ord('5'):
            spatial_fx_engine.active_mode = "elasticWeb"
        elif key == ord('6'):
            spatial_fx_engine.active_mode = "hologramOrb"
        elif key == ord('7'):
            spatial_fx_engine.active_mode = "none"
        elif key == ord('c'):
            air_draw_engine.clear()
        elif key == ord('s'):
            show_skeleton = not show_skeleton
        elif key == 32:
            if shutter_sound:
                shutter_sound.play()
            snap_path = os.path.join(OS_SNAPSHOT_DIR, f"snapshot_{int(time.time())}.png")
            cv2.imwrite(snap_path, frame)
            print(f"Snapshot saved to: {snap_path}")

    cap.release()
    cv2.destroyAllWindows()

if __name__ == "__main__":
    main()
