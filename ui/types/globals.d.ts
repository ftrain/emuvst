// What the screen's scripts share as globals, for TypeScript's checker (tsconfig.json). Not loaded by the page.
declare var module: { exports: any } | undefined;
declare function require(id: string): any;
// the screen's other modules, not yet typed (each file's own window.S88X), and what the hosts give
declare var S88G: any;
declare var S88D: any;
declare var S88L: any;
declare var S88Web: any;
declare var S88PNG: any;
declare var S88Boot: any;
declare var S88Text: any;
declare var S88Blitter: any;
declare var S88Inst: any;
declare var S88BootScreen: any;
declare var S88BootMode: any;
declare var STELLATE88_UI: any;
declare var VSE88: any;
declare var __JUCE__: any;
declare var __s88: any;
declare var claude: any;
declare var webkitAudioContext: typeof AudioContext;
