// HELP, the manual and its tutorials (ui/os/app/help.js, ui/os/hires/pages/v-help.js; the data in ui/manual)

/** a part of a page, as the manual explains it: the commands that live there */
interface HelpArea { name: string; where?: string; text: string; cmds: string[] }
/** one task, step by step */
interface HelpHowto { title: string; steps: string[] }
/** a chapter: a page of the machine (or THE MACHINE, what is everywhere) */
interface HelpChapter { key: string; title: string; lead: string; about: string[]; areas: HelpArea[]; howto: HelpHowto[] }
/** an icon family in the glossary: each icon, what it is a picture of */
interface HelpIconFamily { family: string; title: string; icons: { name: string; is: string }[] }
/** a tutorial's step: done when cmd (or one of cmds) runs, with args among its arguments if given; try: an example of
 *  the rest of its arguments (what the test runs it with) */
interface HelpStep { text: string; cmd?: string; cmds?: string[]; args?: Record<string, unknown>; try?: Record<string, unknown>; page?: string }
/** a tutorial: a first song, step by step; page: where it starts */
interface HelpTutorial { key: string; title: string; about: string; page?: string; steps: HelpStep[] }
interface HelpApi {
  CHAPTERS: string[];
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
