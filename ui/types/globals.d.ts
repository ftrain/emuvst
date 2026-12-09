// What the screen's scripts share as globals, for TypeScript's checker (tsconfig.json). Not loaded by the page.
declare var module: { exports: any } | undefined;
declare function require(id: string): any;
// the screen's other modules (each file's own window.S88X; the shapes in ui/types/shell.d.ts), and what the hosts give
/** the engine's backend in a browser (ui/web-backend.js) or on the native machine (src/machine/js/host.js); none in the plugin */
declare var S88Web: S88WebApi | undefined;
declare var S88BootScreen: S88BootScreenApi;
/** the start-up screen's mode, when the native machine says (a word; the screen keeps only a mode it knows) */
declare var S88BootMode: string | undefined;
declare var STELLATE88_UI: S88UiGlobal;
/** the VSE-88's module factory, once ui/vse88.js has loaded */
declare var VSE88: VseFactory | undefined;
/** the plugin's web view (JUCE), only there */
declare var __JUCE__: JuceGlobal | undefined;
/** CPU A's natives, only on the native machine */
declare var __s88: S88Natives;
/** claude.ai's page API, only inside an artifact */
declare var claude: ClaudeHost | undefined;
declare var webkitAudioContext: typeof AudioContext;
