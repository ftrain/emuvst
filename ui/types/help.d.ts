// HELP, the manual and its tutorials (ui/os/app/help.js, ui/os/hires/pages/v-help.js; the data in ui/manual)

/** a part of a page, as the manual explains it: the commands that live there */
interface HelpArea { name: string; where?: string; text: string; cmds: string[] }
/** one task, step by step */
interface HelpHowto { title: string; steps: string[] }
/** a chapter: a page of the machine (or THE MACHINE, what is everywhere) */
interface HelpChapter { key: string; title: string; lead: string; about: string[]; areas: HelpArea[]; howto: HelpHowto[]; parts?: string }
/** an icon family in the glossary: each icon, what it is a picture of */
interface HelpIconFamily { family: string; title: string; icons: { name: string; is: string }[] }
/** a tutorial's step: done when cmd (or one of cmds) runs, with args among its arguments if given; try: an example of
 *  the rest of its arguments (what the test runs it with) */
interface HelpStep { text: string; cmd?: string; cmds?: string[]; args?: Record<string, unknown>; try?: Record<string, unknown>; page?: string }
/** a tutorial: a first song, step by step; page: where it starts */
interface HelpTutorial { key: string; title: string; about: string; page?: string; steps: HelpStep[] }
/** THE BLOCKS: a microcode's node kinds, a page each (its ports and settings as text) */
interface HelpBlockFamily { key: string; title: string; about: string; nodes: { type: string; group: string; about: string; ins: string; outs: string; params: string }[] }
interface HelpApi {
  CHAPTERS: string[];
  /** the chapters after the pages': icons, blocks, tutorials */
  EXTRA: string[];
  titleOf(key: string): string;
  /** THE BLOCKS, read from the three microcodes' tables */
  blocks(): HelpBlockFamily[];
  ch: Record<string, HelpChapter>;
  icons: HelpIconFamily[];
  tuts: HelpTutorial[];
  ready: Promise<void> | null;
  /** fetch the manual (once) */
  load(): Promise<void>;
  /** where a command is explained */
  find(id: string): { ch: string; area: string } | null;
  /** the icon of a chapter about a part of a page (GENRE DESIGN on DESIGN); '' for a page's own chapter */
  partIcon(key: string): string;
  /** the tutorial under way, and the step it is on */
  tut(): HelpTutorial | null;
  step(): HelpStep | null;
  /** the command of the control under the pointer (the surface says: F1 looks it up) */
  hovered(): string;
}
interface S88AppApi {
  help: HelpApi;
}
