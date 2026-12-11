// The AudioWorklet's scope, for TypeScript's checker (tsconfig.worklet.json: ui/worklet.js alone, no DOM). TypeScript
// ships no library for this scope, so what worklet.js uses of it is declared here; s88engine.js's module (emscripten's)
// as the worklet calls it. Not loaded by the page.

/** the worklet's port to the page (a MessagePort, as much of it as is used) */
interface WorkletPort {
  onmessage: ((e: { data: any }) => void) | null;
  postMessage(message: any): void;
}
declare class AudioWorkletProcessor {
  readonly port: WorkletPort;
  constructor();
}
declare function registerProcessor(name: string, ctor: new (options: any) => AudioWorkletProcessor & { process(inputs: Float32Array[][], outputs: Float32Array[][], params?: Record<string, Float32Array>): boolean }): void;
declare var sampleRate: number;
declare var currentTime: number;

/** emscripten's module for the engine (src/stellate88/WasmApi.cpp's exports) */
interface S88EngineModule {
  HEAPU8: Uint8Array; HEAPF32: Float32Array;
  lengthBytesUTF8(s: string): number; stringToUTF8(s: string, p: number, n: number): void; UTF8ToString(p: number): string;
  _malloc(n: number): number; _free(p: number): void;
  _s88_init(rate: number, block: number): void;
  _s88_call(cmd: number, args: number): number;
  _s88_load_library(json: number, p: number, n: number): number | boolean;
  _s88_load_card(name: number, json: number, p: number, n: number): number;
  _s88_load_tables(json: number, p: number, n: number): number | boolean;
  _s88_midi(port: number, status: number, d1: number, d2: number): void;
  _s88_input?: (on: number) => void; _s88_in_left(): number; _s88_in_right(): number;
  _s88_process(n: number): void; _s88_out_left(): number; _s88_out_right(): number;
  _s88_status(full: number): number;
}
declare var S88Engine: (o: { wasmBinary: ArrayBuffer; print(): void; printErr(): void }) => Promise<S88EngineModule>;

// the clocks: the scope may have performance (Chrome's does, Safari's has not); __s88now is the engine's (Prof.h)
declare var performance: { now(): number } | undefined;
declare var __s88now: () => number;

/** the worklet's own timing of process() (the 'cpu' call's worklet: ui/types/bridge.d.ts has it for the page) */
interface WorkletTiming { ms: number; peak: number; late: number; blocks: number }
