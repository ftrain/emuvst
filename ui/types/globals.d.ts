// What the screen's scripts share as globals, for TypeScript's checker (tsconfig.json). Not loaded by the page.
declare var module: { exports: any } | undefined;
declare function require(id: string): any;
