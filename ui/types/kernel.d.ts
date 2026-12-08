// The song kernel's shapes, for TypeScript's checker (tsconfig.json). Not loaded by the page.
// The song as stored is what ui/os/doc/schema.js declares (S.song); these are the fields the kernel's code reads, the
// schema the authority on ranges and defaults. A field the schema has and these do not is an error to fix here.

/** A JSON path into the song: keys and indexes. */
type Path = (string | number)[];

type SetOp = { op: 'set'; path: Path; value: any };
type SpliceOp = { op: 'splice'; path: Path; at: number; n: number; items: any[] };
type MoveOp = { op: 'move'; path: Path; at: number; n: number; to: number };
/** Every change to the song is one of these (ui/os/doc/ops.js). */
type Op = SetOp | SpliceOp | MoveOp;

interface Note {
  s: number; n: number; l?: number; v?: number; p?: number; c?: number; r?: number; o?: number; g?: number; a?: number;
  w?: string; ph?: string; cl?: number;
}
interface Mangle { type: string; on?: number; p?: Record<string, any> }
interface Lane { dst: string; vals: number[]; play?: string; on?: number; shape?: string; intensity?: number }
interface SubVar { rep: number; notes: Note[] }
interface Sub { s: number; len: number; lo: number; hi: number; sel?: number; vars: SubVar[] }
interface Pattern { name: string; len: number; notes: Note[]; mangles: Mangle[]; lanes: Lane[]; subs?: Sub[] }
interface Program { name: string; patch?: any; kit?: any[] | null }
interface Track {
  name: string; color?: string; mode: number; patch?: any; kit?: any[] | null; lyric?: string; word?: number;
  level?: number; pan?: number; width?: number; sends?: number[]; mute?: number; solo?: number; padMute?: number; padSolo?: number;
  patterns: Pattern[]; cur?: number; div?: number; groove?: number; human?: number; snap?: number; midiCh?: number; follow?: string;
  insert?: any; inserts?: any[]; decay?: number; dac?: string; tuning?: any; role?: string; programs?: Program[];
  lang?: string; wordsFrom?: number; eq?: any; out?: number; sendPre?: number[]; phase?: number; vid?: number;
}
interface Scene { id: string; name?: string; pats: number[]; padMute?: number[]; color?: string; lanes?: Lane[]; prog?: string }
interface Section { scene: string; bars: number; repeat?: number; pc?: number[] }
interface Chord { deg?: string; root?: string; q: string; inv?: number; bass?: string; beats: number; tr?: number }
interface Prog { id: string; name?: string; chords: Chord[]; home?: Chord | null }
interface Group { name?: string; level?: number; pan?: number; sends?: number[]; sendPre?: number[]; [k: string]: any }
interface Song {
  v?: number; name?: string; id?: string; bpm?: number; swing?: number; swingDiv?: number; key?: number; scale?: string; tuning?: any;
  master?: number; tracks: Track[]; tempo?: { bar: number; bpm: number }[]; scenes: Scene[]; sections: Section[]; curScene?: number;
  fx?: any[]; fxOrder?: number[]; fxPin?: number; prog?: { text?: string; bars?: number }; progs?: Prog[]; perform?: any; seed?: number;
  tables?: any[]; band?: any; pron?: Record<string, string>; fold?: any; machine?: any; mix?: any; video?: any; groups?: Group[]; remix?: any;
}

/** ui/os/doc/ops.js: window.S88Ops */
interface S88OpsApi {
  clone<T>(x: T): T;
  get(doc: any, path: Path): any;
  apply<D>(doc: D, op: Op): D;
  invert(doc: any, op: Op): Op;
  applyAll<D>(doc: D, ops: Op[]): D;
  invertAll(doc: any, ops: Op[]): Op[];
  equal(a: any, b: any): boolean;
  diff(a: any, b: any, path?: Path, out?: Op[]): Op[];
  set(path: Path, value: any): SetOp;
  splice(path: Path, at: number, n: number, items?: any[]): SpliceOp;
  insert(path: Path, at: number, ...items: any[]): SpliceOp;
  remove(path: Path, at: number, n?: number): SpliceOp;
  move(path: Path, at: number, n: number, to: number): MoveOp;
  describe(op: Op): string;
}

/** A song not yet checked (a file, an old version, the migration's input): its lists are lists of anything. */
interface RawSong { tracks?: any[]; scenes?: any[]; sections?: any[]; band?: any; [k: string]: any }

/** a scene's music (names.js): tracks playing notes, how full, whether the drums play */
interface SceneMeasure { n: number; fill: number; drums: boolean }
/** ui/os/doc/names.js: window.S88Names. Its songs are raw: the migration hands it songs not yet checked. */
interface S88NamesApi {
  measure(song: RawSong, sc: any): SceneMeasure;
  peakWord(song: RawSong): string;
  roles(song: RawSong, extra?: string[]): { sec: string[]; secs: any[]; alone: string[] };
  sceneNames(song: RawSong, ids: string[]): string[];
  nameFor(song: RawSong, pats: number[], at?: number, bars?: number): string;
  generic(name: any): boolean;
  copyName(song: RawSong, name: any): string;
}

/** ui/os/doc/fold.js: window.S88Fold */
interface S88FoldApi { fold<T extends RawSong | null | undefined>(s: T): T; MAX: number }
/** what the fold-down did to a song (song.fold) */
interface FoldReport { name: string; how: string; into: string; program?: number }

// the modules as globals (window.X in the page, globalThis.X in node)
declare var S88Ops: S88OpsApi;
declare var S88Fold: S88FoldApi;
declare var S88Names: S88NamesApi;
declare var S88Schema: any;
declare var S88Edits: any;
declare var S88: any;
declare var S88Chords: any;
