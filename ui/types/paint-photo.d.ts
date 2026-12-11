// PAINT's photos (docs/STELLATE88.md 43.18): ui/os/app/paint-photo.js (the maths, the PHOTO panel's state and its
// commands) and ui/os/hires/pages/v-paint-photo.js (the panel's drawing, the photo over the canvas, the file decoded),
// beside ui/types/paint.d.ts.

/** a photo as it came: w x h, RGBA */
interface PhotoImage { w: number; h: number; data: ArrayLike<number> & { subarray(a: number, b: number): ArrayLike<number> } }
/** the part of a photo the picture shows, in the photo's pixels (it may reach past the photo) */
interface PhotoWindow { x: number; y: number; w: number; h: number }
/** PHOTO's settings: the window (fit: FILL, FIT, STRETCH; zoom 100..800; x, y -100..100), the retouches (bright,
 * contrast -100..100; poster 2..16 levels a gun, 16 none), the dither (NONE, 4 X 4, 8 X 8, DIFFUSE), the palette (own 1:
 * made from the photo, `colours` of them; 0: the picture's) */
interface PhotoValues { fit: number; zoom: number; x: number; y: number; bright: number; contrast: number; poster: number; dither: number; own: number; colours: number }
/** a photo as a picture: its pixels, the picture's palette, how many colours were the photo's to use */
interface PhotoMade { px: Uint8Array; pal: number[]; n: number }
/** the pure maths (os/app/paint-photo.js; module.exports in node): colours are 12-bit, 0xRGB */
interface PaintPhotoMaths {
  /** 8-bit guns as the nearest 12-bit colour */
  c12(r: number, g: number, b: number): number;
  /** how far apart two 12-bit colours look */
  dist(a: number, b: number): number;
  FITS: string[]; DITHERS: string[]; DEF: PhotoValues;
  window(sw: number, sh: number, W: number, H: number, o?: Partial<PhotoValues>): PhotoWindow;
  crop(src: PhotoImage, x: number, y: number, w: number, h: number): { w: number; h: number; data: Uint8ClampedArray } | null;
  /** the window scaled to W x H, RGBA (each pixel its block's mean; black outside the photo) */
  scale(src: PhotoImage, W: number, H: number, win?: PhotoWindow | null): Uint8ClampedArray;
  /** brightness and contrast as a table of the 256 answers */
  curve(bright: number, contrast: number): Uint8Array;
  /** POSTERISE's table: n levels a gun (null: left alone) */
  steps(n: number): Uint8Array | null;
  adjust(rgba: ArrayLike<number>, bright: number, contrast: number): Uint8ClampedArray;
  posterise(rgba: ArrayLike<number>, n: number): Uint8ClampedArray;
  adjustPal(pal: number[], bright: number, contrast: number): number[];
  posterisePal(pal: number[], n: number): number[];
  /** a palette from the photo: at most n colours, dark to bright */
  medianCut(rgba: ArrayLike<number>, n: number): number[];
  /** the palette with the colours in entries 1 up */
  withColours(pal: number[], colours: number[]): number[];
  /** the ordered dither's thresholds, n x n (4 or 8) */
  bayer(n: number): number[];
  /** how far an ordered dither pushes a gun for these entries of the palette */
  spread(pal: number[], first?: number, last?: number): number;
  quantise(rgba: ArrayLike<number>, W: number, H: number, pal: number[], o?: { dither?: number; first?: number; last?: number; spread?: number }): Uint8Array;
  /** indexed pixels as RGBA in their palette's colours */
  rgbaOf(px: ArrayLike<number>, pal: number[]): Uint8ClampedArray;
  /** a picture's pixels in palette `from` as the entries of `to` that look nearest */
  remap(px: ArrayLike<number>, W: number, H: number, from: number[], to: number[], o?: { dither?: number; first?: number; last?: number; keep?: number | boolean }): Uint8Array;
  /** the retouches on the scaled photo */
  retouched(scaled: Uint8ClampedArray, o?: Partial<PhotoValues>): Uint8ClampedArray;
  /** the colours chosen */
  coloured(rgba: ArrayLike<number>, W: number, H: number, pal: number[], o?: Partial<PhotoValues>): PhotoMade;
  /** all of it */
  make(src: PhotoImage, W: number, H: number, pal: number[], o?: Partial<PhotoValues>): PhotoMade;
}
