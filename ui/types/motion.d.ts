// MOTION and SOLID, the picture programs that move (docs/ROADMAP.md 2): their types, loose where the cores are plain
// data and arithmetic. The cores: ui/os/app/motion-core.js, solid-core.js; the scenes in the song, the commands and
// the source: ui/os/app/motion.js; the views: ui/os/hires/pages/v-motion.js, ui/os/lores/lo-motion.js.

/** a key: the whole pose at a time in sixteenths */
interface MotionKey { t: number; x: number; y: number; z: number; s: number; r: number; rx: number; ry: number; p: number; ease: string; wait: number; [k: string]: any }
/** a shape (flat) or a solid on the stage */
interface MotionShape { kind: string; col: number; fill: number; w: number; h: number; n: number; pts: number[][]; text: string; clip: number; path: number[][]; follow: number; vel: number; pitch: string; shade: string; dither: number; keys: MotionKey[]; [k: string]: any }
/** a scene: the stage, its length in bars, the camera and the lights */
interface MotionScene { name: string; slot: number; bars: number; loop: number; bg: number; track: number; shapes: MotionShape[]; cam: { yaw: number; pitch: number; eye: number }; lights: { az: number; el: number; level: number }[]; amb: number; [k: string]: any }
/** a frame drawn: 320 by 200 palette indexes, what it cost in the chip's cycles */
interface MotionFrame { px: Uint8Array; pixels: number; cost: number; tris: number; [k: string]: any }
/** window.S88Motion (pure) */
interface S88MotionApi { [k: string]: any; render(sc: MotionScene, t: number, o?: any): MotionFrame }
/** window.S88Solid (pure) */
interface S88SolidApi { [k: string]: any }
/** window.S88App.motion */
interface MotionApp { [k: string]: any }
interface Window { S88Motion: S88MotionApi; S88Solid: S88SolidApi }
interface S88AppApi { motion: MotionApp }
interface S88ScreenApi {
  /** the views of VID a program brings: its canvas and its panel, by the view's name */
  vidViews: Record<string, { canvas(x: number, y: number, w: number, h: number): void; panel(x: number, y: number, w: number, h: number): void }>;
}
interface UiState { motion?: { scene: number; sel: number; at: number; tool: string; tab: string } }
interface VidVideo { motion?: (MotionScene | null)[] }
interface VidApi {
  /** the clip a scene draws into this slot now, a frame at a time (null: the song's own clip plays) */
  liveClip?(s: Song, slot: number): { n: number; pal: any; frames: Uint8Array[]; cycle: any } | null;
}
