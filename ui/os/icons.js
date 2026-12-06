// STELLATE 88 system software: the icon set and the pointers, in the manner of Windows 3.1
// (Susan Kare drew those too): a black outline, flat colours, a white highlight on the top left
// and a shade on the bottom right, things drawn as things. Bitmaps sit on the logical grid at a
// whole multiple, never scaled by a fraction.
//
// The bitmaps are made, not typed: each icon is a drawing of vector shapes in tools/icons/src/*.mjs,
// rasterised at pixel centres with no antialiasing, outlined, then finished pixel by pixel; node
// tools/make_icons.mjs writes them into the block below (docs/icons/METAPHORS.md says what each is).
//
// A bitmap is rows of characters: '.' clear, '#' the outline (black in a colour icon; the ink passed
// in for a one-colour glyph), '+' the accent passed in; a lower-case letter is a material, shaded by
// where it sits (its top-left edge in the highlight, its bottom-right edge in the shade: G.MAT); an
// upper-case letter is one flat colour (FLAT). Sizes: 12 (the glyphs in buttons), 16 (tools, effects,
// remix pads, small operator kinds) and 32 (the operator kinds). Extends window.S88G.
(function () {
'use strict';
const G = window.S88G;
const FLAT = { K: 'vBlack', W: 'vWhite', S: 'vSilver', G: 'vGrey', R: 'vMaroon', Y: 'vOlive', N: 'vNavy', T: 'vTeal', P: 'vPurple', D: 'vGreen',
  A: 'mCh', L: 'mE', E: 'vRed', J: 'vYellow', F: 'mP', U: 'mB', B: 'brown', H: 'wellText', X: 'opTABLE', Z: 'mY', O: 'mO', Q: 'mQ', I: 'mDl', V: 'mV', M: 'mMl' };
// ======================================================================= BEGIN GENERATED (tools/make_icons.mjs)
// The bitmaps, made from tools/icons/src/*.mjs (vector shapes, rasterised at pixel centres, then pixel fixes).
// Edit those and run node tools/make_icons.mjs; never edit these rows by hand.
const I = G.ICONS = {
  // a green triangle: go
  play: { 12: ['............', '...##.......', '..#gg#......', '..#ggg##....', '..#ggggg#...', '..#gggggg#..', '..#gggggg#..', '..#ggggg#...', '..#ggg##....', '..#gg#......', '...##.......', '............'] },
  // a square block: stop
  stop: { 12: ['............', '..########..', '.#dddddddd#.', '.#dddddddd#.', '.#dddddddd#.', '.#dddddddd#.', '.#dddddddd#.', '.#dddddddd#.', '.#dddddddd#.', '.#dddddddd#.', '..########..', '............'] },
  // a red lamp: record
  rec: { 12: ['.....##.....', '...##rr##...', '..#rrrrrr#..', '.#rrrrrrrr#.', '.#rrWrrrrr#.', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '.#rrrrrrrr#.', '.#rrrrrrrr#.', '..#rrrrrr#..', '...##rr##...', '.....##.....'] },
  // an arrow chasing its tail: go round again
  loop: { 12: ['....#b##....', '...##bbb#...', '..#bbbbbb#..', '.#bbbbbb#...', '#bbb#b##....', '#bb#.#...##.', '#bb#....#bb#', '#bb#....#bb#', '#bbb####bbb#', '.#bbbbbbbb#.', '..#bbbbbb#..', '...######...'] },
  // a wooden metronome, its arm swinging
  metro: { 12: ['....###..#..', '...#nnn##...', '...#nn###...', '..#nn#mm#...', '..#nn#mm#...', '..#nnn###...', '.#nnnn#nn#..', '.#nnn#nnn#..', '.#nnn#nnn#..', '#nnn#nnnnn#.', '#dddddddddd#', '.##########.'] },
  // a green cross: add one
  plus: { 12: ['.....##.....', '....#gg#....', '....#gg#....', '....#gg#....', '.####gg####.', '#gggggggggg#', '#gggggggggg#', '.####gg####.', '....#gg#....', '....#gg#....', '....#gg#....', '.....##.....'] },
  // a red bar: take one away, zoom out
  minus: { 12: ['............', '............', '............', '.##########.', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '.##########.', '............', '............', '............', '............'] },
  // a red X: remove this one
  del: { 12: ['..#.........', '.#r#....##..', '.#rr#..#rr#.', '.#rrr##rrr#.', '..#rrrrrr#..', '...#rrrr#...', '...#rrrr#...', '..#rrrrrr#..', '.#rrr##rrr#.', '.#rr#..#rr#.', '.#r#....##..', '..#.........'] },
  // a metal dustbin with its lid: delete
  trash: { 12: ['.....##.....', '....#mm#....', '..########..', '.#mmmmmmmm#.', '..##....##..', '..#mmmmmm#..', '..#mm#m#m#..', '..#mm#m#m#..', '..#mm#m#m#..', '..#mm#m#m#..', '..#mmmmmm#..', '...######...'] },
  // two sheets of paper, one copied from the other
  dup: { 12: ['.######.....', '#wwwwww#....', '#wwwwww#....', '#wwwwww#....', '#www########', '#www#wwwwww#', '#www#wwwwww#', '#www#wSSSSw#', '.####wwwwww#', '....#wSSSww#', '....#wwwwww#', '....########'] },
  // an arrow turning back to the left
  undo: { 12: ['..#b#.......', '.#bb######..', '#bbbbbbbbb#.', '#bbbbbbbbbb#', '.#bb#####bbb', '..#b#....#bb', '...#.....#bb', '.........#bb', '...######bbb', '..#bbbbbbbb#', '..#bbbbbbb#.', '...#######..'] },
  // an arrow turning back to the right
  redo: { 12: ['.......#b#..', '..######bb#.', '.#bbbbbbbbb#', '#bbbbbbbbbb#', 'bbb#####bb#.', 'bb#....#b#..', 'bb#.....#...', 'bb#.........', 'bbb######...', '#bbbbbbbb#..', '.#bbbbbbb#..', '..#######...'] },
  // a broom: sweep it back to plain
  init: { 12: ['.........#n#', '........#nnn', '.......#nnn#', '......#nnn#.', '...###nnn#..', '..#yy#nn#...', '##yyyy##....', 'yyyyYyy#....', '#yyYyY#.....', '.#YyYy#.....', '..#Yy#......', '...##.......'] },
  // a name field and the text cursor: type a new name
  rename: { 12: ['............', '.......###..', '.##########.', '#wwwwwww#ww#', '#wwwwwww#ww#', '#wKKwKww#ww#', '#wKKwKww#ww#', '#wwwwwww#ww#', '#wwwwwww#ww#', '.##########.', '.......###..', '............'] },
  // a green tick: done
  check: { 12: ['............', '.........#..', '........#g#.', '.......#ggg#', '..#...#gggg#', '.#g#.#gggg#.', '#ggg#gggg#..', '#ggggggg#...', '.#ggggg#....', '..#g#g#.....', '...#.#......', '............'] },
  // the power switch sign: on and off
  power: { 12: ['....#gg#....', '....#gg#....', '..###gg###..', '.#gg#gg#gg#.', '#ggg#gg#ggg#', '#gg##gg##gg#', '#gg#.##.#gg#', '#gg#....#gg#', '#ggg####ggg#', '.#gggggggg#.', '..#gggggg#..', '...######...'] },
  // a steel cog: settings
  gear: { 12: ['.....##.....', '..###mm###..', '.#mmmmmmmm#.', '.#mmmmmmmm#.', '.#mmmmmmmm#.', '#mmmm##mmmm#', '#mmmm##mmmm#', '.#mmmmmmmm#.', '.#mmmmmmmm#.', '.#mmmmmmmm#.', '..###mm###..', '.....##.....'] },
  // two links of a chain: joined
  link: { 12: ['......####..', '....##mmm##.', '....#mmmmm##', '...#mm###mm#', '..##mm#.#mm#', '.#mm#m###mm#', '#mm##mm#mm#.', '#mm#.#mm###.', '#mm###m##...', '.#mmmmm#....', '..#mmm#.....', '...###......'] },
  // two arrows crossing: shuffled
  random: { 12: ['.......#vv#.', '##...##vvvv#', 'vv#.##vvvvv#', '#vv##vv#vv#.', '.###vv##v#..', '.##vv##.#...', '##vv####v#..', '#vv##vv#vv#.', 'vv##.#vvvvv#', '###...#vvvv#', '.......#vv#.', '.......#v#..'] },
  // a die showing five: at random
  dice: { 12: ['.##########.', '#wwwwwwwwww#', '#wwwwwwwwww#', '#ww#wwww#ww#', '#wwwwwwwwww#', '#wwwwRRwwww#', '#wwwwRRwwww#', '#wwwwwwwwww#', '#ww#wwww#ww#', '#wwwwwwwwww#', '#wwwwwwwwww#', '.##########.'] },
  // a loaf of bread: bake into notes
  bake: { 12: ['............', '............', '...######...', '..#nnn#nn#..', '.#n#nnn#n##.', '#nnn#nn#nn##', '#nnn#nnnnn##', '#nnnnnnnnnnn', '#nnnnnnnnnnn', '#nnnnnnnnnnn', '.##nnnnnn###', '...######...'] },
  // two drumsticks crossed over a drum: a fill
  fill: { 12: ['.n........n.', '.nn......nn.', '..nn....nn..', '...nn..nn...', '....nnnn....', '.###nnnn###.', '#wwwnnnwwww#', '#wwwwwwwwww#', '#rrrwwwwrrr#', '#WWWWWWWWWW#', '#rrrrrrrrrr#', '.##########.'] },
  // three dots: there is more
  more16: { 12: ['............', '............', '............', '.##..##..##.', '#mm##mm##mm#', 'mmmmmmmmmmmm', 'mmmmmmmmmmmm', '#mm##mm##mm#', '.##..##..##.', '............', '............', '............'], 16: ['................', '................', '................', '................', '................', '.###...##...###.', '#mmm#.#mm#.#mmm#', '#mmm##mmmm##mmm#', '#mmm##mmmm##mmm#', '#mmm#.#mm#.#mmm#', '.###...##...###.', '................', '................', '................', '................', '................'] },
  // a blue arrow up
  up: { 12: ['.....##.....', '....#bb#....', '...#bbbb#...', '..#bbbbbb#..', '.#bbbbbbbb#.', '..##bbbb##..', '...#bbbb#...', '...#bbbb#...', '...#bbbb#...', '...#bbbb#...', '...#bbbb#...', '....####....'] },
  // a blue arrow down
  down: { 12: ['....####....', '...#bbbb#...', '...#bbbb#...', '...#bbbb#...', '...#bbbb#...', '.###bbbb###.', '#bbbbbbbbbb#', '.#bbbbbbbb#.', '..#bbbbbb#..', '...#bbbb#...', '....#bb#....', '.....##.....'] },
  // a blue arrow left
  left: { 12: ['............', '....#.......', '...#b#......', '..#bb######.', '.#bbbbbbbbb#', '#bbbbbbbbbb#', '#bbbbbbbbbb#', '.#bbbbbbbbb#', '..#bb######.', '...#b#......', '....#.......', '............'] },
  // a blue arrow right
  right: { 12: ['......#.....', '.....#b#....', '.....#bb#...', '.#####bbb#..', '#bbbbbbbbb#.', '#bbbbbbbbbb#', '#bbbbbbbbbb#', '#bbbbbbbbb#.', '.#####bbb#..', '.....#bb#...', '.....#b#....', '......#.....'] },
  // a small black triangle: a menu opens here
  caret: { 12: ['............', '............', '............', '............', '..#######...', '...#####....', '....###.....', '.....#......', '............', '............', '............', '............'] },
  // a 3.5" floppy disk: keep it
  save: { 12: ['.#########..', '#bbMMM#Mbb#.', '#bbMMM#Mbbb#', '#bbMMMMMbbb#', '#bbbbbbbbbb#', '#bbbbbbbbbb#', '#bbWWWWWWbb#', '#bbWSSSSWbb#', '#bbWWWWWWbb#', '#bbWSSSSWbb#', '#bbWWWWWWbb#', '.##########.'] },
  // a yellow folder, open
  open: { 12: ['.####.......', '#oooo#####..', '#ooooooooo#.', '#ooooooooo#.', '#oo#########', '#o#yyyyyyyyy', '##yyyyyyyyy#', '##yyyyyyyyy#', '##yyyyyyyy#.', '#yyyyyyyyy#.', '#yyyyyyyyy#.', '.#########..'] },
  // a green arrow out of a tray: send it out
  export: { 12: ['....#g#.....', '...#ggg#....', '..#ggggg#...', '...##gg#....', '....#gg#....', '....#gg#....', '.####gg####.', '#d#.#gg#.#d#', '#d########d#', '#dddddddddd#', '#dddddddddd#', '.##########.'] },
  // a blue arrow into a tray: bring it in
  import: { 12: ['....#bb#....', '....#bb#....', '....#bb#....', '..###bb##...', '.#bbbbbbb#..', '..#bbbbbb#..', '.###bbbb###.', '#d#.#bb#.#d#', '#d########d#', '#dddddddddd#', '#dddddddddd#', '.##########.'] },
  // a clean page, its corner turned: a new one
  newdoc: { 12: ['#wwwww#.....', '#wwwww##....', '#wwwww#w#...', '#wwwww#ww#..', '#wwwww#####.', '#wwwwwwwwg#.', '#wwwwwwwwg##', '#wwwwwwggggg', '#wwwwwwggggg', '#wwwwwwwwg##', '#wwwwwwwww#.', '.#########..'] },
  // a yellow folder: a category
  folder: { 12: ['............', '.####.......', '#yyyy######.', '#yyyyyyyyyy#', '############', '#yyyyyyyyyy#', '#yyyyyyyyyy#', '#yyyyyyyyyy#', '#yyyyyyyyyy#', '#yyyyyyyyyy#', '#yyyyyyyyyy#', '.##########.'] },
  // a gold star: a preset, a favourite
  star: { 12: ['............', '.....##.....', '....#yy#....', '....#yy#....', '.####yy####.', '#yyyyyyyyyy#', '.##yyyyyy##.', '...#yyyy#...', '..#yyyyyy#..', '..#yy##yy#..', '..#y#..#y#..', '...#....#...'] },
  // a yellow pencil: draw
  pencil: { 12: ['........#pp#', '.......#mppp', '......#mmmpp', '.....#yymmm#', '....#yyyym#.', '...#yyyyy#..', '..#yyyyy#...', '.#yyyyy#....', '.#nyyy#.....', '.#nny#......', '#####.......', '.#..........'] },
  // a pink and blue eraser: rub it out
  eraser: { 12: ['............', '............', '...########.', '..#pppppbbb#', '.#pppppbbb##', '#pppppbbb#b#', 'p########bb#', 'ppppp#bbbbb#', 'ppppp#bbbb#.', 'ppppp#bbb#..', '#########...', '............'] },
  // an open hand: pick it up, move it
  hand: { 12: ['............', '...#.#####..', '..##s#s#s###', '.##ss#s#s#s#', '#s#ss#s#s#s#', 'sssss#s#s#s#', '#ssssssssss#', '.#sssssssss#', '..#ssssssss#', '..#ssssssss#', '...#ssssss#.', '....######..'] },
  // piano keys: play it on the keys
  piano: { 12: ['............', '.##########.', '#wwKKwwKKww#', '#wwKKwwKKww#', '#wwKKwwKKww#', '#wwKKwwKKww#', '#wwKKwwKKww#', '#www#www#ww#', '#www#www#ww#', '#www#www#ww#', '#www#www#ww#', '.##########.'] },
  // a row of step keys, some lit: the step grid
  steps: { 12: ['............', '............', '############', '#oo#mm#oo#mm', '#oo#mm#oo#mm', '#oo#mm#oo#mm', '############', '#mm#oo#mm#mm', '#mm#oo#mm#mm', '#mm#oo#mm#mm', '############', '............'] },
  // a guitar neck, three fingers on its strings: a chord
  chord: { 12: ['............', '............', '.##########.', '#n#W#nMnnnn#', '##WWW#SS#SS#', '#n#W#nM#W#n#', '#SS#SS#WWW##', '#n#W#nM#W#n#', '##WWW#SS#SS#', '#n#W#nMnnnn#', '.##########.', '............'] },
  // a magnet: snap to the scale
  scale: { 12: ['...######...', '..#rrrrrr#..', '.#rrrrrrrr#.', '#rrrrrrrrrr#', '#rrr####rrr#', '#rrr#..#rrr#', 'rrr#...#rrr#', 'rrr#...#rrr#', 'rrr#...#rrr#', 'm###...#m###', 'mmm#...#mmm#', '###.....###.'] },
  // an accordion, its bellows pressed shut: fold the rows away
  fold: { 12: ['............', '.###.#.#.##.', '#rrw#w#w#rr#', '#rrwmwmwmrr#', '#rrwmwmwmrr#', '#rrwmwmwmrr#', '#rrwmwmwmrr#', '#rrwmwmwmrr#', '#rrwmwmwmrr#', '#rrw#w#w#rr#', '.###.#.#.##.', '............'] },
  // the accent mark: play it harder
  accent: { 12: ['..#.........', '.#o###......', '#ooooo##....', '.#oooooo##..', '..##oooooo#.', '....##oooo#.', '....##oooo#.', '..##oooooo#.', '.#oooooo##..', '#ooooo##....', '.#o###......', '..#.........'] },
  // a playground slide: one note slides into the next (303 slide)
  slide: { 12: ['............', '.#.###......', '#m#qqq#.....', '#m#qqqq#....', '#m#m#qqq#...', '#m#m##qqq#..', '#m#m#.#qqq#.', '#m#m#..#qq##', '#m#m#..#qqqq', '#m#m#...##q#', '#m#m#.....#.', '.#.#........'] },
  // a clothes iron: smooth it out
  smooth: { 12: ['............', '....#######.', '...#ddddddd#', '...#ddddddd#', '...#d####dd#', '...#d####dd#', '..#mmmmmmmm#', '.#mmmmmmmmm#', '#mmmmmmmmmm#', '#mmmmmmmmmm#', '.##########.', '............'] },
  // a lightning bolt: at once
  jump: { 12: ['......#y#...', '.....#yy#...', '....#yy#....', '....#yy###..', '...#yyyyyy#.', '..#yyyyyy#..', '.#yyyyyy#...', '..###yy#....', '....#yy#....', '....#y#.....', '...#y#......', '....#.......'] },
  // a staircase: in steps
  stairs: { 12: ['........#gg#', '........#gg#', '......###gg#', '.....#ggggg#', '...###ggggg#', '..#gggggggg#', '..#gggggggg#', '###gggggggg#', 'ggggggggggg#', 'ggggggggggg#', 'ggggggggggg#', '###########.'] },
  // a clapperboard: a scene
  scene: { 12: ['.....######.', '#####w#ww##.', 'www#ww#ww#w#', '#ww#ww#####.', '############', 'ddddddddddd#', 'ddddddddddd#', 'ddWWWWWWWWd#', 'ddddddddddd#', 'ddWWWWWdddd#', 'ddddddddddd#', '###########.'] },
  // a loudspeaker with a red cross: silent
  mute: { 12: ['......#.....', '.....#m#....', '....#mm#....', '####mmm#....', 'mmmmmmmEE.EE', 'mmmmmmm#EEE.', 'mmmmmmm#EEE.', 'mmmmmmm#E.EE', '####mmm#....', '....#mm#....', '.....#m#....', '......#.....'] },
  // a loudspeaker and its sound: hear it
  speaker: { 12: ['......#.....', '.....#m#....', '....#mm#.##.', '####mmm##.#.', 'mmmmmmm##..#', 'mmmmmmm#.#.#', 'mmmmmmm#.#.#', 'mmmmmmm##..#', '####mmm##.#.', '....#mm#.##.', '.....#m#....', '......#.....'] },
  // headphones: hear this one alone
  solo: { 12: ['............', '...######...', '..#dddddd#..', '.#dd####dd#.', '#dd#....#dd#', '#d#.....##d#', 'rrr#...#rrr#', 'rrr#...#rrr#', 'rrr#...#rrr#', 'rrr#...#rrr#', 'rrr#...#rrr#', '###.....###.'] },
  // a wooden ruler: a straight line
  ruler: { 12: ['............', '............', '###########.', 'yyyyyyyyyyy#', 'yy#y#y#y#y##', 'yyyy#yyy#yy#', 'yyyyyyyyyyy#', 'yyyyyyyyyyy#', '###########.', '............', '............', '............'] },
  // a shape and its reflection: flip it over
  flip: { 12: ['.....##.....', '....#bb#....', '...#bbbb#...', '..#bbbbbb#..', '.#bbbbbbbb#.', '..########..', '#.#########.', '.#wwwwwwww#.', '..#wwwwww#..', '...#wwww#...', '....#ww#....', '.....##.....'] },
  // footprints: follow the chords
  follow: { 12: ['.......K.K..', '..........K.', '.......KKK..', '......KKKKK.', '.......KKKK.', '..K.K..KKK..', '.K......K...', '..KKK.......', '.KKKKK......', '.KKKK.......', '..KKK.......', '...K........'] },
  // a rubber stamp: the same slice again and again (small)
  stutter: { 12: ['....#nn#....', '...#nnnn#...', '....#nn#....', '....#nn#....', '.####nn###..', '#nnnnnnnnn#.', '#nnnnnnnnn#.', '#rrrrrrrrr#.', '.#########..', '............', '.EE..EE..EE.', '.EE..EE..EE.'] },
  // clips laid out on their lanes: the arrangement
  pSong: { 12: ['.##########.', '#oooooo#ooo#', '#oooooo#ooo#', '############', '..#bbbb#bbb#', '..#bbbb#bbb#', '############', '#ggg#gg#ggg#', '#ggg#gg#ggg#', '.###.######.', '.......#....', '............'] },
  // two quavers, beamed: the notes
  pPattern: { 12: ['....########', '...#vvvvvvvv', '...#vvvvvvvv', '...#vv####vv', '...#vv#..#vv', '...#vv#..#vv', '...#vv####vv', '.###vv#vvvvv', '#vvvvv#vvvv#', '#vvvv##vvvv#', '#vvvv#.####.', '.####.......'] },
  // the ISD-88 sound chip, on its legs
  pSound: { 12: ['..#.#.#.#...', '.#M#M#M#M#..', '.#M#M#M#M##.', '#dddddddddd#', '#ddWddddddd#', '##ddddddddd#', '##dddGGGGGd#', '#dddddddddd#', '#dddddddddd#', '.#M#M#M#M##.', '.#M#M#M#M#..', '..#.#.#.#...'] },
  // a stack of wave cards: the wavetables
  pTable: { 12: ['...#kkkkkkkk', '...#kXXXXkkk', '.##########k', '.#kkkkkkkk#X', '.#kXXXXkkk#X', '#########k##', 'kkkkkkkk#X#.', 'kXXXXkkk#X#.', 'XXkkXXkk###.', 'kkkkkXXX#...', 'kkkkkkXX#...', '#########...'] },
  // a jack plug on its patch cord: modulation
  pMod: { 12: ['............', '............', '............', '...###......', '..#rrr###...', '..#rrrmmm##.', '.#yrrrmmm##.', '#yyrrr###...', '#yy###......', 'yy#.........', 'yy#.........', '#y#.........'] },
  // a cassette: the samples
  pSample: { 12: ['............', '###########.', 'ddddddddddd#', 'ddOOOOOOOOd#', 'ddwwwwwwwwd#', 'ddwKWKKWKwd#', 'ddwwwwwwwwd#', 'ddddddddddd#', 'ddd######dd#', 'dddGGGGGGdd#', '###########.', '............'] },
  // a microphone: the singer
  pVoice: { 12: ['....#mm#....', '...#mmmm#...', '..#mmmmmm#..', '..#mGGGGm#..', '..#mmmmmm#..', '..#mGGGGm#..', '...#mmmm#...', '....#dd#....', '....#dd#....', '...##dd##...', '..#dddddd#..', '...######...'] },
  // eggs scrambled in a pan: the notes stirred into a new shape
  pMangle: { 12: ['...####.....', '..#dddd#....', '.#dddddd#...', '#ddKJKKdd#..', 'ddKJJWJKdd#.', 'ddKJJJJJdd#.', 'ddJWJJWJdd#.', 'ddKJJWJJdd#.', '#ddKKJJddn#.', '.#ddddddnnn#', '..#dddd##nnn', '...####..#nn'] },
  // three faders: the mixer
  pMix: { 12: ['..#...#...#.', '..#.####..#.', '..##mEEE#.#.', '..##mmmm#.#.', '..#.#######.', '..#...##mEE#', '####..##mmm#', 'mEEE#.#.###.', 'mmmm#.#...#.', '####..#...#.', '..#...#...#.', '..#...#...#.'] },
  // four drum pads, one lit: play it live
  pPerform: { 12: ['.####..####.', '#mmmm##oooo#', '#mmmm##oooo#', '#mmmm##oooo#', '#mmmm##oooo#', '.####..####.', '.####..####.', '#mmmm##mmmm#', '#mmmm##mmmm#', '#mmmm##mmmm#', '#mmmm##mmmm#', '.####..####.'] },
  // a chart of the stars: the band, Stellate
  pBand: { 12: ['.##########.', '#kkkkkkkkkk#', '#kkkkkJkkkk#', '#kkkkJJJkkk#', '#kkkkUJUkkk#', '#kkkkUkkUkk#', '#kkkUkkkUJk#', '#kkJUkkkJJJ#', '#kJJJkkkkJk#', '#kkJkkkkkkk#', '#kkkkkkkkkk#', '.##########.'] },
  // a box of floppy disks: your songs
  pFiles: { 12: ['..####......', '.#bMMb####..', '.#bbbboMMo#.', '.#bbbboooo#.', '.#bbbboooo#.', '.#bbbboooo#.', '#nnnnnnnnnn#', '#nnnnnnnnnn#', '#nnWWWWWWnn#', '#nnnnnnnnnn#', '#nnnnnnnnnn#', '.##########.'] },
  // a keyboard lit blue: a poly track, chords
  mPOLY: { 12: ['............', '.##########.', '#bbKKbbKKbb#', '#bbKKbbKKbb#', '#bbKKbbKKbb#', '#bbKKbbKKbb#', '#bbKKbbKKbb#', '#bbb#bbb#bb#', '#bbb#bbb#bb#', '#bbb#bbb#bb#', '#bbb#bbb#bb#', '.##########.'] },
  // one note with its flag: a mono line
  mMONO: { 12: ['......##....', '.....#oo#...', '.....#oo#...', '.....#ooo#..', '.....#oooo#.', '.....#oo#o#.', '..####oo##..', '.#oooooo#...', '#ooooooo#...', '#oooooo#....', '.#oooo#.....', '..####......'] },
  // a snare drum: a drum track
  mDRUMS: { 12: ['............', '....####....', '.###wwww###.', '#wwwwwwwwww#', '#wwwwwwwwww#', '#rrrwwwwrrr#', '#rrrrrrrrrr#', '#WWWWWWWWWW#', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '.##########.'] },
  // an oscilloscope showing a sine: the oscillator (small)
  oOSC: { 12: ['############', 'mmmmmmmmmmmm', 'mkkkkkkkkmmm', 'mkkAAkkkkmmm', 'mkAAAAkkkmdm', 'mAAkkAAkkmmm', 'mkkkkkAAAmmm', 'mkkkkkkAAmmm', 'mkkkkkkkkmmm', 'mmmmmmmmmmmm', 'mmmmmmmmmmmm', '############'] },
  // an oscilloscope showing a sine: the oscillator
  T_OSC: { 12: ['############', 'mmmmmmmmmmmm', 'mkkkkkkkkmmm', 'mkkAAkkkkmmm', 'mkAAAAkkkmdm', 'mAAkkAAkkmmm', 'mkkkkkAAAmmm', 'mkkkkkkAAmmm', 'mkkkkkkkkmmm', 'mmmmmmmmmmmm', 'mmmmmmmmmmmm', '############'], 16: ['################', 'mmmmmmmmmmmmmmmm', 'mmmmmmmmmmmmmmmm', 'mmkkkkkkkkkmmmmm', 'mmkkkkkkkkkmmdmm', 'mmkAAAAkkkkmmmmm', 'mmkAkkAAkkkmmmmm', 'mmAAkkkAkkkmmmmm', 'mmkkkkkAAkkmmdmm', 'mmkkkkkkAAAmmmmm', 'mmkkkkkkkkkmmmmm', 'mmmmmmmmmmmmmmmm', 'mmmmmmmmmmmmmmmm', 'mmmmmmmmmmmmmmmm', '################', '................'], 32: ['................................', '................................', '.##############################.', '#mmmmmmmmmmmmmmmmmmmmmmmmmmmmmm#', '#mmmmmmmmmmmmmmmmmmmmmmmmmmmmmm#', '#mmmmmmmmmmmmmmmmmmmmmmmmmmmmmm#', '#mmmGGGGGGGGGGGGGGGGGWmmmmmmmmm#', '#mmmGTkkkTkkkTkkkTkkkWmmmddmmmm#', '#mmmGkkkkkkkkkkkkkkkkWmmddddmmm#', '#mmmGkkkAAAAkkkkkkkkkWmdddWddmm#', '#mmmGkkAAkkAAkkkkkkkkWmddddddmm#', '#mmmGTkAkTkkATkkkTkkkWmmddddmmm#', '#mmmGkAAkkkkAAkkkkkkkWmmmddmmmm#', '#mmmGkAkkkkkkAkkkkkkkWmmmmmmmmm#', '#mmmGAAkkkkkkAAkkkkkkWmmmmmmmmm#', '#mmmGTkkkTkkkTAkkTkkkWmmmddmmmm#', '#mmmGkkkkkkkkkAAkkkkAWmmddddmmm#', '#mmmGkkkkkkkkkkAkkkkAWmdddWddmm#', '#mmmGkkkkkkkkkkAAkkAAWmddddddmm#', '#mmmGTkkkTkkkTkkAAAAkWmmddddmmm#', '#mmmGkkkkkkkkkkkkAAkkWmmmddmmmm#', '#mmmGkkkkkkkkkkkkkkkkWmmmmmmmmm#', '#mmmWWWWWWWWWWWWWWWWWWmmmmmmmmm#', '#mmmmmmmmmmmmmmmmmmmmmmGGGGGGmm#', '#mmmmmmmmmmmmmmmmmmmmmmmmmmmmmm#', '#mmmmmmmmmmmmmmmmmmmmmmmmmmmmmm#', '#mmmddddmmmmmmmmmmmmmmmmddddmmm#', '.###dddd################dddd###.', '...#dddd#..............#dddd#...', '....####................####....', '................................', '................................'] },
  // a transistor radio: FM, one wave bending another (small)
  oFM: { 12: ['..........#m', '.........#m#', '.########m#.', '#oooooooooo#', '#oooooooooo#', '#oddddoWEWo#', '#o####oWEWo#', '#oddddooooo#', '#o####ooKoo#', '#oooooooooo#', '#oooooooooo#', '.##########.'] },
  // a transistor radio: FM, one wave bending another
  T_FM: { 12: ['..........#m', '.........#m#', '.########m#.', '#oooooooooo#', '#oooooooooo#', '#oddddoWEWo#', '#o####oWEWo#', '#oddddooooo#', '#o####ooKoo#', '#oooooooooo#', '#oooooooooo#', '.##########.'], 16: ['.............#m#', '............#m#.', '...........#m#..', '...........#m#..', '.##########m###.', '#oooooooooooooo#', '#oooooooooooooo#', '#oodddddoWWEWoo#', '#oo#####oWWEWoo#', '#oodddddoWWEWoo#', '#oo#####ooooooo#', '#oodddddommoooo#', '#oodddddommoKoo#', '#oooooooooooooo#', '#oooooooooooooo#', '.##############.'], 32: ['...........................#mm#.', '...........................#mm#.', '...........................#m#..', '...##################......#m#..', '..#dddddddddddddddddd#....#m#...', '..#dddddddddddddddddd#....#m#...', '..#dd##############dd#...#m#....', '..#dd#............#dd#..#m#.....', '..#dd#............#dd#..#m#.....', '.##dd##############dd###m######.', '#oooooooooooooooooooooooooooooo#', '#oooooooooooooooooooooooooooooo#', '#oooooooooooooooo############oo#', '#oooddddddddddddo#wwwwwEwwww#oo#', '#oooddddddddddddo#wwKKKEwwww#oo#', '#oood##########do#wKKwKEwwww#oo#', '#oooddddddddddddo#KKwwwEKwww#oo#', '#oooddddddddddddo#wwwwwEKKwK#oo#', '#oood##########do#wwwwwEwKKK#oo#', '#oooddddddddddddo#wwwwwEwwww#oo#', '#oooddddddddddddo############oo#', '#oood##########dooo###oo###oooo#', '#oooddddddddddddoo#mmm##mmm#ooo#', '#oooddddddddddddo#mmmm##mmmm#oo#', '#oood##########do#mmmm##mmmm#oo#', '#oooddddddddddddo#mmmm##mmmm#oo#', '#ooooooooooooooooo#mmm##mmm#ooo#', '#oooooooooooooooooo###oo###oooo#', '#oooooooooooooooooooooooooooooo#', '#oooooooooooooooooooooooooooooo#', '.##############################.', '................................'] },
  // a stack of wave cards, front to back: the wavetable (small)
  oTABLE: { 12: ['...#kkkkkkkk', '...#kXXXXkkk', '.##########k', '.#kkkkkkkk#X', '.#kXXXXkkk#X', '#########k##', 'kkkkkkkk#X#.', 'kXXXXkkk#X#.', 'XXkkXXkk###.', 'kkkkkXXX#...', 'kkkkkkXX#...', '#########...'] },
  // a stack of wave cards, front to back: the wavetable
  T_TABLE: { 12: ['...#kkkkkkkk', '...#kXXXXkkk', '.##########k', '.#kkkkkkkk#X', '.#kXXXXkkk#X', '#########k##', 'kkkkkkkk#X#.', 'kXXXXkkk#X#.', 'XXkkXXkk###.', 'kkkkkXXX#...', 'kkkkkkXX#...', '#########...'], 16: ['....############', '....#kkkkkkkkkk#', '....#XXXkkkkkkk#', '....#kkXXXkkkkk#', '..############k#', '..#kkkkkkkkkk#X#', '..#kkXXXkkkkk#X#', '..#kXXkXXkkkk###', '############k#..', '#kkkkkkkkkk#X#..', '#kkXXXkkkkk#X#..', '#kXXkXXkkkk###..', '#XXkkkXXkkk#....', '#kkkkkkXXkX#....', '#kkkkkkkXXX#....', '############....'], 32: ['................................', '..........######################', '..........#kkkkkkkkkkkkkkkkkkkk#', '..........#kkkkkkkkkkkkkkkkkkkk#', '..........#kXXXkkkkkkkkkkkkkkkk#', '..........#kkkXXXkkkkkkkkkkkkkk#', '..........#kkkkkXXXkkkkkkkkkkkk#', '..........#kkkkkkkXXXkkkkkkkkkk#', '.....######################kkkk#', '.....#kkkkkkkkkkkkkkkkkkkk#kkkk#', '.....#kkkkkkkkkkkkkkkkkkkk#Xkkk#', '.....#kkkkkXXXkkkkkkkkkkkk#XXXk#', '.....#kkkkXXkXXkkkkkkkkkkk#kkXk#', '.....#kkkXXkkkXXkkkkkkkkkk#kkkk#', '.....#kkXXkkkkkXXkkkkkkkkk#kkkk#', '.....#kXXkkkkkkkXXkkkkkkkk######', '######################kkXk#.....', '#kkkkkkkkkkkkkkkkkkkk#kXXk#.....', '#kkkkkkkkkkkkkkkkkkkk#XXkk#.....', '#kkkkkXXXkkkkkkkkkkkk#Xkkk#.....', '#kkkXXXkXXXkkkkkkkkkk#kkkk#.....', '#kkkXkkkkkXkkkkkkkkkk#kkkk#.....', '#kkXXkkkkkXXkkkkkkkkk######.....', '#kXXkkkkkkkXXkkkkkkkk#..........', '#kkkkkkkkkkkXXkkkkkXk#..........', '#kkkkkkkkkkkkXkkkkkXk#..........', '#kkkkkkkkkkkkXXXkXXXk#..........', '#kkkkkkkkkkkkkkXXXkkk#..........', '#kkkkkkkkkkkkkkkkkkkk#..........', '#kkkkkkkkkkkkkkkkkkkk#..........', '######################..........', '................................'] },
  // a screen with a bent sine: phase distortion (small)
  oPD: { 12: ['############', 'qqqqqqqqqqqq', 'qkkkkkkkkkkq', 'qkFFkkkkkkkq', 'qkFFkkkkkkkq', 'qkFFkkkkkkkq', 'qFFFFkkkkkkq', 'qkkkFFkkkkFq', 'qkkkkFFkkFFq', 'qkkkkkFFFFkq', 'qqqqqqqqqqqq', '############'] },
  // a screen with a bent sine: phase distortion
  T_PD: { 12: ['############', 'qqqqqqqqqqqq', 'qkkkkkkkkkkq', 'qkFFkkkkkkkq', 'qkFFkkkkkkkq', 'qkFFkkkkkkkq', 'qFFFFkkkkkkq', 'qkkkFFkkkkFq', 'qkkkkFFkkFFq', 'qkkkkkFFFFkq', 'qqqqqqqqqqqq', '############'], 16: ['################', 'qqqqqqqqqqqqqqqq', 'qkkkkkkkkkkkkkkq', 'qkkkkkkkkkkkkkkq', 'qkkFFkkkkkkkkkkq', 'qkkFFkkkkkkkkkkq', 'qkkFFkkkkkkkkkkq', 'qkkFFFkkkkkkkkkq', 'qkFFkFkkkkkkkkkq', 'qkkkkFFkkkkkkFkq', 'qkkkkkFFkkkkFFkq', 'qkkkkkkFFkkFFkkq', 'qkkkkkkkFFFFkkkq', 'qkkkkkkkkkkkkkkq', 'qqqqqqqqqqqqqqqq', '################'], 32: ['................................', '................................', '.##############################.', '#qqqqqqqqqqqqqqqqqqqqqqqqqqqqqq#', '#qqqqqqqqqqqqqqqqqqqqqqqqqqqqqq#', '#qqkkkkkkkkkkkkkkkkkkkkkkkkkkqq#', '#qqkkkkkkkkkkkkkkkkkkkkkkkkkkqq#', '#qqkkkkkkkkkkkkkkkkkkkkkkkkkkqq#', '#qqkkkFFkGGGGkkkkkkkkkkkkkkkkqq#', '#qqkkkFFFGkkGGkkkkkkkkkkkkkkkqq#', '#qqkkkFFFkkkkGGkkkkkkkkkkkkkkqq#', '#qqkkFFGFkkkkkGkkkkkkkkkkkkkkqq#', '#qqkkFFGFkkkkkGGkkkkkkkkkkkkkqq#', '#qqkkFGkFkkkkkkGkkkkkkkkkkkkkqq#', '#qqkkFGkFFkkkkkGGkkkkkkkkkkkkqq#', '#qqkkFkkFFkkkkkkGkkkkkkkkkkkkqq#', '#qqkFFkTkFkTkTkTGTkTkTkTkTkTkqq#', '#qqkFFkkkFFkkkkkkGkkkkkkkkkFkqq#', '#qqkkkkkkFFFkkkkkGGkkkkkkkkFkqq#', '#qqkkkkkkkFFFkkkkkGkkkkkkkFFkqq#', '#qqkkkkkkkkFFFkkkkGGkkkkkFFFkqq#', '#qqkkkkkkkkkFFFkkkkGkkkkFFFkkqq#', '#qqkkkkkkkkkkFFFkkkGGkkFFFGkkqq#', '#qqkkkkkkkkkkkFFFkkkGFFFFGkkkqq#', '#qqkkkkkkkkkkkkFFFFFFFFFGkkkkqq#', '#qqkkkkkkkkkkkkkFFFFFFkkkkkkkqq#', '#qqkkkkkkkkkkkkkkkkkkkkkkkkkkqq#', '#qqqqqqqqqqqqqqqqqqqqqqqqqqqqqq#', '#qqqqqqqqqqqqqqqqqqqqqqqqqqqqqq#', '.##############################.', '................................', '................................'] },
  // a guitar, its string plucked (small)
  oPLUCK: { 12: ['...#BS#.....', '...#BS#.....', '...#BS#.....', '..##BS##.yy.', '.#nnnSnn#yy.', '.#nnnSnn#...', '.#nnnSnn#...', '.#nnnSnn#...', '#nnnnSnnn#..', '#nnnnSnnn#..', '.#nnnSnn#...', '..#nnSn#....'] },
  // a guitar, its string plucked
  T_PLUCK: { 12: ['...#BS#.....', '...#BS#.....', '...#BS#.....', '..##BS##.yy.', '.#nnnSnn#yy.', '.#nnnSnn#...', '.#nnnSnn#...', '.#nnnSnn#...', '#nnnnSnnn#..', '#nnnnSnnn#..', '.#nnnSnn#...', '..#nnSn#....'], 16: ['.....#BSB#......', '.....#BSB#......', '.....#BSB#......', '.....#BSB#......', '....#nBSB#.####.', '...#nnnSnn##yyy#', '...#nnnSnn##yyy#', '...#nnnSnn#.#y#.', '...#nnKSnn#..#..', '..#nnnKSnnn#....', '.#nnnnKSnnnn#...', '.#nnnnnSnnnn#...', '.#nnnnnSnnnn#...', '.#nnnnnSnnnn#...', '..#nnnnSnnn#....', '...##nnnn##.....'], 32: ['..........#BBBBB#...............', '..........#BSBSB#...............', '..........#BSBSB#.K.............', '...........#SBS#..K.............', '...........#SBS#.K..K...........', '...........#SBS#...K............', '...........#SBS#..K.............', '..........##SBS#.....KK.........', '.........#nnSBSn#..KK...........', '........#nnnSBSnn#..............', '.......#nnnnSBSnnn#.............', '......#nnnnnSnSnnnn#.#########..', '......#nnnnnSnSnnnn#.#yyyyyyy#..', '.....#nnnnnnSnSnnnnn#.#yyyyyy#..', '......#nnnnnSnSnnnn#...#yyyyy#..', '......#nnnnnSKSnnnn#....#yyy#...', '.......#nnnKSKSnnn#......#y.#...', '......#nnnKKSKSKnnn#......##....', '.....#nnnnKKSKSKnnnn#...........', '....#nnnnnnKSKSnnnnnn#..........', '....#nnnnnnnSKSnnnnnn#..........', '...#nnnnnnnnSnSnnnnnnn#.........', '...#nnnnnnnnSnSnnnnnnn#.........', '...#nnnnnnnnSnSnnnnnnn#.........', '...#nnnnnnnnSnSnnnnnnn#.........', '....#nnnnnnnSnSnnnnnn#..........', '....#nnnnKKKSKSKKKnnn#..........', '.....#nnnKKKKKKKKKnn#...........', '......#nnnnnnnnnnnn#............', '.......##nnnnnnnn##.............', '.........########...............', '................................'] },
  // a cassette: a recording (small)
  oSAMPLE: { 12: ['............', '###########.', 'ddddddddddd#', 'ddOOOOOOOOd#', 'ddwwwwwwwwd#', 'ddwKWKKWKwd#', 'ddwwwwwwwwd#', 'ddddddddddd#', 'ddd######dd#', 'dddGGGGGGdd#', '###########.', '............'] },
  // a cassette: a recording
  T_SAMPLE: { 12: ['............', '###########.', 'ddddddddddd#', 'ddOOOOOOOOd#', 'ddwwwwwwwwd#', 'ddwKWKKWKwd#', 'ddwwwwwwwwd#', 'ddddddddddd#', 'ddd######dd#', 'dddGGGGGGdd#', '###########.', '............'], 16: ['................', '###############.', 'ddddddddddddddd#', 'ddddddddddddddd#', 'ddOOOOOOOOOOOOd#', 'ddwwwwwwwwwwwwd#', 'ddwwKWKKKKWKwwd#', 'ddwwWWWKKWWWwwd#', 'ddwwKWKKKKWKwwd#', 'ddwwwwwwwwwwwwd#', 'ddddddddddddddd#', 'ddddd######dddd#', 'dddd#GGGGGG#ddd#', 'dddd#GGGGGG#ddd#', '###############.', '................'], 32: ['................................', '................................', '................................', '................................', '.##############################.', '#dddddddddddddddddddddddddddddd#', '#dddddddddddddddddddddddddddddd#', '#ddSddddddddddddddddddddddddSdd#', '#dddwwwwwwwwwwwwwwwwwwwwwwwwddd#', '#dddOOOOOOOOOOOOOOOOOOOOOOOOddd#', '#dddOOOOOOOOOOOOOOOOOOOOOOOOddd#', '#dddwwwwwwwwwwwwwwwwwwwwwwwwddd#', '#dddwwwwwwwwwwwwwwwwwwwwwwwwddd#', '#dddwwwwwKKWWKKKKKKWWKKwwwwwddd#', '#dddwwwwwKWWWWBBBBWWWWKwwwwwddd#', '#dddwwwwwKWKWWBBBBWKWWKwwwwwddd#', '#dddwwwwwKWWWWBBBBWWWWKwwwwwddd#', '#dddwwwwwKKWWKKKKKKWWKKwwwwwddd#', '#dddwwwwwwwwwwwwwwwwwwwwwwwwddd#', '#dddddddddddddddddddddddddddddd#', '#dddddddddddddddddddddddddddddd#', '#dddddd##################dddddd#', '#dddddd#GGGGGGGGGGGGGGGG#dddddd#', '#ddddd#dGGGGGGGGGGGGGGGGd#ddddd#', '#ddSdd#dGGKGGGGGGGGGGKGGd#ddSdd#', '#dddd#dGGGGGGGGGGGGGGGGGGd#dddd#', '#dddd#dddddddddddddddddddd#dddd#', '.##############################.', '................................', '................................', '................................', '................................'] },
  // a face, singing (small)
  oVOICE: { 12: ['........#ppp', '..#######K##', '.#ssssss#K#.', '#ssssssssK#.', 'sssssssspp#.', 'sss#ss#spp#.', 'ssssssssss#.', 'ssssssssss#.', 'ssssRRssss#.', '#sssRRsss#..', '.#ssssss#...', '..######....'] },
  // a face, singing
  T_VOICE: { 12: ['........#ppp', '..#######K##', '.#ssssss#K#.', '#ssssssssK#.', 'sssssssspp#.', 'sss#ss#spp#.', 'ssssssssss#.', 'ssssssssss#.', 'ssssRRssss#.', '#sssRRsss#..', '.#ssssss#...', '..######....'], 16: ['............###.', '...........#ppp#', '...######..#ppp#', '..#ssssss#.#K##.', '.#ssssssss##K#..', '#ssssssssss#K#..', 'ssssssssssssK#..', 'sss#ssss#sspK#..', 'ssssssssssppp#..', 'ssssssssssppp#..', 'sssssRsssssp#...', 'ssssRRRsssss#...', '#sssRRRssss#....', '.#sssRssss#.....', '..#ssssss#......', '...######.......'], 32: ['................................', '................................', '.......................#######..', '......................#Kpppppp#.', '......................##pppppp#.', '.........######.......##pppppp#.', '.......##ssssss##.....##K#####..', '.....##ssssssssss##...##K#......', '....#ssssssssssssss#..##K#......', '...#ssssssssssssssss#.##K#......', '..#ssssssssssssssssss###K#......', '..#ss###sssssss###sss###K#......', '.#ssssssssssssssssssss##K#......', '.#ssss##sssssss##sssss##K#......', '#sssss##sssssss##ssssss#K#......', '#sssssssssssssssssssppp#K#......', '#sssssssssssssssssspppp#p#......', '#ssssssssssssssssspppppppp#.....', '#sssFFssssssssssssFFpppppp#.....', '#ssssssssssRssssssspppppp#......', '#ssssssssRRRRRsssssspppp#.......', '#sssssssRRRRRRRssssssss#........', '.#ssssssRRRRRRRsssssss#.........', '.#ssssssRRRRRRRsssssss#.........', '..#sssssRRRRRRRssssss#..........', '..#ssssssREEERsssssss#..........', '...#sssssssRssssssss#...........', '....#ssssssssssssss#............', '.....##ssssssssss##.............', '.......##ssssss##...............', '.........######.................', '................................'] },
  // a snare drum and its sticks (small)
  oDRUM: { 12: ['#n#.......#n', '.#n#.....#n#', '..#n#####n#.', '.###wwwwn##.', '#wwwwwwwwww#', '#wwwwwwwwww#', '#rrrwwwwrrr#', '#SSSSSSSSSS#', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '.###rrrr###.'] },
  // a snare drum and its sticks
  T_DRUM: { 12: ['#n#.......#n', '.#n#.....#n#', '..#n#####n#.', '.###wwwwn##.', '#wwwwwwwwww#', '#wwwwwwwwww#', '#rrrwwwwrrr#', '#SSSSSSSSSS#', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '.###rrrr###.'], 16: ['.#n#.........#n#', '..#n#.......#n#.', '...#n#.....#n#..', '....#n#...#n#...', '...###n###n##...', '.##wwwwnwnwww##.', '#wwwwwwwwwwwwww#', '#wwwwwwwwwwwwww#', '#rrwwwwwwwwwwrr#', '#SSSSSSSSSSSSSS#', '#rrrrrrrrrrrrrr#', '#rrrrrrrrrrrrrr#', '#rrrrrrrrrrrrrr#', '#rrrrrrrrrrrrrr#', '.##rrrrrrrrrr##.', '...##########...'], 32: ['.....##....................##...', '....#nn#..................#nn#..', '....#nnn#................#nnn#..', '.....#nnn#..............#nnn#...', '......#nnn#............#nnn#....', '.......#nnn#..........#nnn#.....', '........#nnn#........#nnn#......', '.........#nnn#......#nnn#.......', '..........#nnn#....#nnn#........', '.........###nnn####nnn#.........', '.....####wwwwnnnwwwnnww####.....', '...##wwwwwwwwwnnwwwwwwwwwww##...', '..#wwwwwwwwwwWWWWWWwwwwwwwwww#..', '.#wwwwwwwwwwwWWWWWWwwwwwwwwwww#.', '.#wwwwwwwwwwwwwwwwwwwwwwwwwwww#.', '.#rwwwwwwwwwwwwwwwwwwwwwwwwwwr#.', '.#rrrwwwwwwwwwwwwwwwwwwwwwwrrr#.', '.#rrrrrrrwwwwwwwwwwwwwwrrrrrrr#.', '.#SSSSSSSSSSSSSSSSSSSSSSSSSSSS#.', '.#rrrrSrrrrSrrrrSrrrrSrrrrSrrr#.', '.#rrrrSrrrrSrrrrSrrrrSrrrrSrrr#.', '.#rrrrSrrrrSrrrrSrrrrSrrrrSrrr#.', '.#rrrrSrrrrSrrrrSrrrrSrrrrSrrr#.', '.#rrrrSrrrrSrrrrSrrrrSrrrrSrrr#.', '.#rrrrSrrrrSrrrrSrrrrSrrrrSrrr#.', '.#rrrrSrrrrSrrrrSrrrrSrrrrSrrr#.', '.#rrrrSrrrrSrrrrSrrrrSrrrrSrrr#.', '..#rrrSrrrrSrrrrSrrrrSrrrrSrr#..', '...##rrrrrrrrrrrrrrrrrrrrrr##...', '.....####rrrrrrrrrrrrrr####.....', '.........##############.........', '................................'] },
  // an empty socket: nothing plugged in (small)
  oOFF: { 12: ['............', '.##########.', '#wwwwwwwwww#', '#www####www#', '#ww#mmmm#ww#', '#w#m#mm#m#w#', '#w#m#mm#m#w#', '#w#mmmmmm#w#', '#ww#mmmm#ww#', '#www####www#', '#wwwwwwwwww#', '.##########.'] },
  // an empty socket: nothing plugged in
  T_OFF: { 12: ['............', '.##########.', '#wwwwwwwwww#', '#www####www#', '#ww#mmmm#ww#', '#w#m#mm#m#w#', '#w#m#mm#m#w#', '#w#mmmmmm#w#', '#ww#mmmm#ww#', '#www####www#', '#wwwwwwwwww#', '.##########.'], 16: ['.##############.', '#wwwwwwwwwwwwww#', '#wwwwwwwwwwwwww#', '#wwwww####wwwww#', '#www##mmmm##www#', '#www#mmmmmm#www#', '#ww#mmKmmKmm#ww#', '#ww#mmKmmKmm#ww#', '#ww#mmKmmKmm#ww#', '#ww#mmmmmmmm#ww#', '#www#mmmmmm#www#', '#www##mmmm##www#', '#wwwww####wwwww#', '#wwwwwwwwwwwwww#', '#wwwwwwwwwwwwww#', '.##############.'], 32: ['................................', '................................', '....########################....', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwGwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwww########wwwwwwww#...', '...#wwwwwww#mmmmmmmm#wwwwwww#...', '...#wwwwww#mmmmmmmmmm#wwwwww#...', '...#wwwww#mmmmmmmmmmmm#wwwww#...', '...#wwww#mmmmmmmmmmmmmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmmmmmmmmmmmm#wwww#...', '...#wwwww#mmmmmmmmmmmm#wwwww#...', '...#wwwwww#mmmmmmmmmm#wwwwww#...', '...#wwwwwww#mmmKKKmm#wwwwwww#...', '...#wwwwwwww###KKK##wwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwGwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '....########################....', '................................', '................................'] },
  // an empty socket: no effect
  'fx:OFF': { 12: ['............', '.##########.', '#wwwwwwwwww#', '#www####www#', '#ww#mmmm#ww#', '#w#m#mm#m#w#', '#w#m#mm#m#w#', '#w#mmmmmm#w#', '#ww#mmmm#ww#', '#www####www#', '#wwwwwwwwww#', '.##########.'], 16: ['.##############.', '#wwwwwwwwwwwwww#', '#wwwwwwwwwwwwww#', '#wwwww####wwwww#', '#www##mmmm##www#', '#www#mmmmmm#www#', '#ww#mmKmmKmm#ww#', '#ww#mmKmmKmm#ww#', '#ww#mmKmmKmm#ww#', '#ww#mmmmmmmm#ww#', '#www#mmmmmm#www#', '#www##mmmm##www#', '#wwwww####wwwww#', '#wwwwwwwwwwwwww#', '#wwwwwwwwwwwwww#', '.##############.'], 32: ['................................', '................................', '....########################....', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwGwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwww########wwwwwwww#...', '...#wwwwwww#mmmmmmmm#wwwwwww#...', '...#wwwwww#mmmmmmmmmm#wwwwww#...', '...#wwwww#mmmmmmmmmmmm#wwwww#...', '...#wwww#mmmmmmmmmmmmmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmKKmmmmmKKmm#wwww#...', '...#wwww#mmmmmmmmmmmmmm#wwww#...', '...#wwwww#mmmmmmmmmmmm#wwwww#...', '...#wwwwww#mmmmmmmmmm#wwwwww#...', '...#wwwwwww#mmmKKKmm#wwwwwww#...', '...#wwwwwwww###KKK##wwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '...#wwwwwwwwwwwwGwwwwwwwwwww#...', '...#wwwwwwwwwwwwwwwwwwwwwwww#...', '....########################....', '................................', '................................'] },
  // a yellow pencil: exactly where you draw
  pencil16: { 16: ['...........##ppp', '..........##pppp', '.........##mpppp', '........##ymppp#', '.......##yymmm##', '......##yyyyy##.', '.....##yyyyy##..', '....##yyyyy##...', '...##yyyyy##....', '..##yyyyy##.....', '..#nyyyy##......', '..#nyyy##.......', '.##nnn##........', '##Knn##.........', '#KKK##..........', '#####...........'] },
  // an eraser: rub it out
  eraser16: { 16: ['................', '................', '................', '....############', '...##pppppppbbbb', '..##pppppppbbbb#', '###pppppppbbbb##', '###############.', '#ppppppp#bbbbb#.', '#ppppppp#bbbbb#.', '#ppppppp#bbbbb#.', '#ppppppp#bbbbb#.', '#ppppppp#bbbbb#.', '###############.', '................', '................'] },
  // a paintbrush: draws and softens
  smooth16: { 16: ['.............##.', '............#nn#', '...........#nnn#', '..........#nnn#.', '.........#nnn#..', '.......##nnn#...', '......#mnnn#....', '.....#mmmn#.....', '....#bmmmm#.....', '...#bbbmm#......', '..#bbbbb#.......', '.#bbbbb#........', '#bbbbb#.........', '#bbbb#..........', '#bbb#...........', '.###............'] },
  // a flight of steps: a stepped wave
  step16: { 16: ['...........#ggg#', '...........#ggg#', '...........#ggg#', '........####ggg#', '.......#ggggggg#', '.......#ggggggg#', '....####ggggggg#', '...#ggggggggggg#', '...#ggggggggggg#', '...#ggggggggggg#', '####ggggggggggg#', 'ggggggggggggggg#', 'ggggggggggggggg#', 'ggggggggggggggg#', 'ggggggggggggggg#', '###############.'] },
  // a red and white target: aim the automorph
  bullseye16: { 16: ['.......##.......', '....###rr###....', '...#rrrrrrrr#...', '..#rrWWWWWWrr#..', '.#rrWWWWWWWWrr#.', '.#rWWWrrrrWWWr#.', '.#rWWrrrrrrWWr#.', '#rrWWrrWWrrWWrr#', '#rrWWrrWWrrWWrr#', '.#rWWrrrrrrWWr#.', '.#rWWWrrrrWWWr#.', '.#rrWWWWWWWWrr#.', '..#rrWWWWWWrr#..', '...#rrrrrrrr#...', '....###rr###....', '.......##.......'] },
  // a red and white target: aim at a frame
  bullseye: { 12: ['...##rr##...', '..#rrrrrr#..', '.#rrrWWrrr#.', '#rrWWWWWWrr#', '#rrWWrrWWrr#', 'rrWWrrrrWWrr', 'rrWWrrrrWWrr', '#rrWWrrWWrr#', '#rrWWWWWWrr#', '.#rrrWWrrr#.', '..#rrrrrr#..', '...##rr##...'], 16: ['.......##.......', '....###rr###....', '...#rrrrrrrr#...', '..#rrWWWWWWrr#..', '.#rrWWWWWWWWrr#.', '.#rWWWrrrrWWWr#.', '.#rWWrrrrrrWWr#.', '#rrWWrrWWrrWWrr#', '#rrWWrrWWrrWWrr#', '.#rWWrrrrrrWWr#.', '.#rWWWrrrrWWWr#.', '.#rrWWWWWWWWrr#.', '..#rrWWWWWWrr#..', '...#rrrrrrrr#...', '....###rr###....', '.......##.......'] },
  // an arrow going round: turn the cube
  rotate16: { 16: ['.......#b#......', '.....###bb##....', '....#bb#bbbb#...', '...#bbb#bbbbb#..', '..#bbbb#bbb##...', '.#bbb###bb#.....', '.#bb#..#b#......', '.#bb#...#...###.', '#bbb#......#bbb#', '.#bb#......#bb#.', '.#bb#......#bb#.', '.#bbb##..##bbb#.', '..#bbbb##bbbb#..', '...#bbbbbbbb#...', '....#bbbbbb#....', '.....######.....'] },
  // a cube: the frames in three dimensions
  cube16: { 16: ['....###########.', '...#ccccccccccN#', '..#ccccccccccN##', '.#ccccccccccN#N#', '#ccccccccccN#NN#', '############NNN#', '#bbbbbbbbbb#NNN#', '#bbbbbbbbbb#NNN#', '#bbbbbbbbbb#NNN#', '#bbbbbbbbbb#NNN#', '#bbbbbbbbbb#NNN#', '#bbbbbbbbbb#NN#.', '#bbbbbbbbbb#N#..', '#bbbbbbbbbb##...', '#bbbbbbbbbb#....', '.###########....'] },
  // waves one behind the other, like hills: the 3D view
  waterfall16: { 16: ['................', '........##......', '.......#gg#.....', '......#ggg#.....', '.....##gggg#....', '....#ee#ggg#....', '...#eee#gggg#.#.', '..##eeee#ggg##g#', '.#eeeeee#gggggg#', '#eeeeeeee######.', '#eeeeeeee##e#...', 'eeeeeeeeeeee#...', 'eeeeee######....', 'eeeeee##e#......', 'eeeeeeeee#......', '#########.......'] },
  // an arrow into a frame: morph to here
  morph16: { 16: ['................', '.......########.', '......#kkkkkkkk#', '......#kkkkkkkk#', '....#.#kkkkkkkk#', '...#g##kkkXXkkk#', '####gg#kkXXXkkk#', 'gggggggkkXkXXkk#', 'gggggggkXXkkXkk#', '####gg#kkkkkXXk#', '...#g##kkkkkkXX#', '....#.#kkkkkkXX#', '......#kkkkkkkk#', '......#kkkkkkkk#', '.......########.', '................'] },
  // a level-crossing barrier: the sound let through, then stopped, in time
  'fx:TRANCE GATE': { 12: ['#rr#........', '#rr#........', '#rr#........', '#dd########.', '#ddWEEWWEEW#', '#ddWEEWWEEW#', '#dd#EE##EE#.', '#dd###..##..', '#dd#........', '#dd#........', 'dddd#.......', '####........'], 16: ['.#r#............', '#rrr#...........', '#rrr#...........', '#rrr#...........', '#ddd#...........', '#ddd###########.', '#dddWWEEWWEEWWE#', '#dddWWEEWWEEWWE#', '#dddWWEEWWEEWWE#', '#ddd###########.', '#ddd#...........', '#ddd#...........', '#ddd#...........', '#ddd#...........', 'ddddd#..........', '#####...........'] },
  // a cleaver: chops the sound
  'fx:CHOPPER': { 12: ['............', '#######.....', 'mmmmmmm#....', 'mmmmmmm####.', 'mmmmm#mnnnn#', 'mmmmmmmnnnn#', 'mmmmmmm####.', 'mmmmmmm#....', 'mWWWWWW#....', '#######.....', '............', '............'], 16: ['................', '................', '.#########......', '#mmmmmmmmm#.....', '#mmmmmm#mm######', '#mmmmm###mnnnnnn', '#mmmmmm#mmnnnnnn', '#mmmmmmmmmnnnnnn', '#mmmmmmmmm######', '#mmmmmmmmm#.....', '#mmmmmmmmm#.....', '#WWWWWWWWW#.....', '.#########......', '................', '................', '................'] },
  // a funnel: lets some through
  'fx:FILTER': { 12: ['.##########.', '#BBBBBBBBBB#', '.#oooooooo#.', '..#oooooo#..', '...#oooo#...', '....#oo#....', '....#oo#....', '....#oo#....', '....#oo#....', '.....##.....', '............', '......A.....'], 16: ['................', '.##############.', '#oBBBBBBBBBBBBo#', '.#oooooooooooo#.', '..#oooooooooo#..', '...#oooooooo#...', '....#oooooo#....', '.....#oooo#.....', '......#oo#......', '......#oo#......', '......#oo#......', '......#oo#......', '......#oo#......', '.......##.......', '........A.......', '........A.......'] },
  // a flame: hot, driven
  'fx:DRIVE': { 12: ['....#rr###..', '...#rrrrrr#.', '..#rrrrrrr#.', '.#rrrrrrrr#.', '.#rrrrrrrr#.', '.#rrryyrrr#.', '.#rrryyrrr#.', '.#rryyyyrr#.', '.#rryyyyrr#.', '.#rryyyyrr#.', '..#rryyrr#..', '...##rr##...'], 16: ['.......##.##....', '....###rr#rr#...', '...#rrrrrrrr#...', '...#rrrrrrrr#...', '...#rrrrrrrrr#..', '..#rrrrrrrrrr#..', '..#rrrryyrrr#...', '..#rrryyyyrrr#..', '..#rrryyyyrrr#..', '..#rryyyyyyrr#..', '..#rryyyyyyrr#..', '..#rryyyyyyrr#..', '..#rryyyyyyrr#..', '...#rryyyyrr#...', '....##rrrr##....', '......####......'] },
  // a wave in blocks: fewer bits
  'fx:CRUSHER': { 12: ['............', '....##......', '...#vv#.....', '..##vv##....', '.#vvvvvv#...', '.#vvvvvv#...', '##vvvvvv##..', 'vvvvvvvvvv#.', 'vvvvvvvvvv##', 'vvvvvvvvvvvv', 'vvvvvvvvvvvv', '############'], 16: ['................', '................', '................', '....##..........', '...#vv#.........', '..##vv##........', '.#vvvvvv#.......', '.#vvvvvv#.......', '##vvvvvv##......', 'vvvvvvvvvv#.....', 'vvvvvvvvvv##..##', 'vvvvvvvvvvvv##vv', 'vvvvvvvvvvvvvvvv', 'vvvvvvvvvvvvvvvv', 'vvvvvvvvvvvvvvvv', '################'] },
  // two speakers and the sound moving between them
  'fx:AUTOPAN': { 12: ['............', '............', '##.......###', 'dd#.#..##ddd', 'dd##b##b#ddd', 'dd#bbbbbbddd', 'dd#bbbbbbddd', 'dd##b##b#ddd', 'dd#.#..##ddd', '##.......###', '............', '............'], 16: ['................', '................', '................', '................', '###...#..#...###', 'ddd#.#b##b#.#ddd', 'ddd##bb##bb##ddd', 'ddd#bbb##bbb#ddd', 'ddd#bbbbbbbbbddd', 'ddd#bbbbbbbbbddd', 'ddd###b##b###ddd', '###...#..#...###', '................', '................', '................', '................'] },
  // a concert hall
  'fx:HALL': { 12: ['.....##.....', '...##ww#....', '..#wwwww##..', '.#wwwwwwww#.', '############', '.#w#w#w#w##.', '.#w#w#w#w##.', '.#w#w#w#w##.', '.#w#w#w#w##.', '############', '#wwwwwwwwww#', '.##########.'], 16: ['.......##.......', '.....##ww##.....', '...##wwwwww##...', '.##wwwwwwwwww##.', '#wwwwwwwwwwwwww#', '#wwwwwwwwwwwwww#', '.#w###w###w##w#.', '.#w#.#w#.#w##w#.', '.#w#.#w#.#w##w#.', '.#w#.#w#.#w##w#.', '.#w#.#w#.#w##w#.', '.#w#.#w#.#w##w#.', '##w###w###w##w##', 'wwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwww', '################'] },
  // a steel plate on springs, ringing
  'fx:PLATE': { 12: ['..#.....#...', '...#.....#..', '..#.....#...', '...#.....#..', '.##########.', '#mmmmmmmmmm#', '#mmGGGGmmmm#', '#mGGmmGGmmm#', '#mmmmmmGGGm#', '#mmmmmmmmmm#', '.##########.', '............'], 16: ['...#........#...', '....#........#..', '...#........#...', '....#........#..', '...#........#...', '.##############.', '#mmmmmmmmmmmmmm#', '#mmmmmmmmmmmmmm#', '#mmGGGGGGmmmmmm#', '#mGGmmmmGGmmmmm#', '#mmmmmmmmGGGGGm#', '#mmmmmmmmmmGGmm#', '#mmmmmmmmmmmmmm#', '.##############.', '................', '................'] },
  // a room with a door
  'fx:ROOM': { 12: ['.##########.', '#yyyyyyyyyy#', '#yyyyyyyyyy#', '#yyyBBByyyy#', '#yyyBBByyyy#', '#yyyBBJyyyy#', '#yyyBBByyyy#', '#nnnBBBnnnn#', '#nnnnnnnnnn#', '#nnnnnnnnnn#', '#nnnnnnnnnn#', '.##########.'], 16: ['.##############.', '#yyyyyyyyyyyyyy#', '#yyyyyyyyyyyyyy#', '#yyyyyyyyyyyyyy#', '#yyyyyBBBByyyyy#', '#yyyyyBBBByyyyy#', '#yyyyyBBBByyyyy#', '#yyyyyBBBJyyyyy#', '#yyyyyBBBByyyyy#', '#yyyyyBBBByyyyy#', '#nnnnnnnnnnnnnn#', '#nnnnnnnnnnnnnn#', '#nnnnnnnnnnnnnn#', '#nnnnnnnnnnnnnn#', '#nnnnnnnnnnnnnn#', '.##############.'] },
  // a fence: the reverb cut short
  'fx:GATED': { 12: ['.##..##..##.', '#nn##nn##nn#', '#nn##nn##nn#', '#nnnnnnnnnn#', '#nn##nn##nn#', '#nn##nn##nn#', '#nn##nn##nn#', '#nnnnnnnnnn#', '#nn##nn##nn#', '#nn##nn##nn#', '#nn##nn##nn#', '.##..##..##.'], 16: ['................', '.##..##..##..##.', '#nn##nn##nn##nn#', '#nn##nn##nn##nn#', '#nn##nn##nn##nn#', 'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', '#nn##nn##nn##nn#', '#nn##nn##nn##nn#', '#nn##nn##nn##nn#', 'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', '#nn##nn##nn##nn#', '#nn##nn##nn##nn#', '.##..##..##..##.', '................'] },
  // repeats, dying away
  'fx:ECHO': { 12: ['............', '.##.........', '#cc#........', '#cc#........', '#cc###......', '#cc#cc#.....', '#cc#cc###...', '#cc#cc#cc#..', '#cc#cc#cc###', '#cc#cc#cc#cc', '#cc#cc#cc#cc', '.##.##.##.##'], 16: ['................', '.##.............', '#cc#............', '#cc#............', '#cc#............', '#cc#.##.........', '#cc##cc#........', '#cc##cc#........', '#cc##cc#.##.....', '#cc##cc##cc#....', '#cc##cc##cc#.##.', '#cc##cc##cc##cc#', '#cc##cc##cc##cc#', '#cc##cc##cc##cc#', '.##..##..##..##.', '................'] },
  // a bat and its ball: left, right
  'fx:PING-PONG': { 12: ['..#####..##.', '.#rrrrr##WW#', '#rrrrrrr#WW#', '#rrrrrrr###.', '#rrrrrrr#...', '#rrrrrrr#...', '#rrrrrnn#...', '.#rrrrnn#...', '..#####nn#..', '.......#nn#.', '.......#n#..', '........#...'], 16: ['....####........', '..##rrrr##.####.', '.#rrrrrrrr##WW#.', '.#rrrrrrrr##WW#.', '#rrrrrrrrrr####.', '#rrrrrrrrrr#....', '#rrrrrrrrrr#....', '#rrrrrrrrrr#....', '.#rrrrrrrr#.....', '.#rrrrrrrr#.....', '..##rrrrnn#.....', '....####nn#.....', '.......#nn#.....', '.......#nn#.....', '.......#nn#.....', '........##......'] },
  // three singers: a chorus
  'fx:ENSEMBLE': { 12: ['............', '............', '..#..##..#..', '.#s##ss##s#.', '#ssssssssss#', '#ssssssssss#', '.#s##ss##s#.', '.###.##.###.', '#rrr#bb#ggg#', 'rrrrbbbbgggg', 'rrrrbbbbgggg', '############'], 16: ['................', '................', '................', '.####.####.####.', '#ssss#ssss#ssss#', '#ssss#ssss#ssss#', 'ssssssssssssssss', '#ss#s#ss#s#ss#s#', '#ssss#ssss#ssss#', '.####.####.####.', '#rrrr#bbbb#gggg#', '#rrrr#bbbb#gggg#', 'rrrrrbbbbbbggggg', 'rrrrrbbbbbbggggg', 'rrrrrbbbbbbggggg', 'rrrrrbbbbbbggggg'] },
  // a comb
  'fx:FLANGER': { 12: ['............', '.##########.', '#yyyyyyyyyy#', '#yyyyyyyyyy#', '#yyyyyyyyyy#', '#y#y#y#y#y#.', '#y#y#y#y#y#.', '#y#y#y#y#y#.', '#y#y#y#y#y#.', '#y#y#y#y#y#.', '.#.#.#.#.#..', '............'], 16: ['................', '.##############.', '#yyyyyyyyyyyyyy#', '#yyyyyyyyyyyyyy#', '#yyyyyyyyyyyyyy#', '#yyyyyyyyyyyyyy#', '#y#y#y#y#y#y#y#.', '#y#y#y#y#y#y#y#.', '#y#y#y#y#y#y#y#.', '#y#y#y#y#y#y#y#.', '#y#y#y#y#y#y#y#.', '#y#y#y#y#y#y#y#.', '#y#y#y#y#y#y#y#.', '#y#y#y#y#y#y#y#.', '.#.#.#.#.#.#.#..', '................'] },
  // a swirl
  'fx:PHASER': { 12: ['............', '....###.....', '..##qqq##...', '.#qqqqqqq#..', '.#qq####q#..', '#qq#q#.#q###', '.#q#q###q#qq', '#qq#qqqq##q#', '.##q#qq##q#.', '..#qq###qq#.', '...#qqqqq#..', '....#####...'], 16: ['................', '................', '................', '.......#####....', '......#qqqqq#...', '.....#qq###qq#..', '....#qq#...#qq#.', '....#q#.#...#q#.', '....#qq#q#..#q#.', '.....#qqq#..#q#.', '......#qq#..#q#.', '.......##...#q#.', '...........#qq#.', '.........##qq#..', '......###qqq#...', '.....#qqqq##....'] },
  // reel to reel, past the heads
  'fx:TAPE ECHO': { 12: ['..###..###..', '.#mmm##mmm#.', '#mmmmmmmmmm#', '#mm#mmmm#mm#', '#mmmmmmmmmm#', '#mmmmmmmmmm#', '.#mmm##mmm#.', '..########..', '.####dd####.', '#BBBBddBBBB#', '.####dd####.', '.....##.....'], 16: ['..####....####..', '.#mmmm#..#mmmm#.', '#mmmmmm##mmmmmm#', 'mmmmmmmmmmmmmmmm', 'mmKmmmKmmmKmmmKm', 'mmmmKmmmmmmmKmmm', 'mmmmmmmmmmmmmmmm', '#mmmKmm##mmmKmm#', '.#mmmm#..#mmmm#.', '.B####....####.B', '..B...........B.', '..B...........B.', '...B...ddd...B..', '...BBBBdddBBBB..', '.......ddd......', '................'] },
  // a sparkle
  'fx:SHIMMER': { 12: ['............', '.....##...A.', '....#yy#....', '....#yy#....', '..###yy###..', '.#yyyyyyyy#.', '.#yyyyyyyy#.', '..###yy###..', '....#yy#....', '....#yy#....', '.A...##.....', '............'], 16: ['.......##.......', '......#yy#......', '..A...#yy#......', '......#yy#...A..', '.....##yy##.....', '....#yyyyyy#....', '.####yyyyyy####.', '#yyyyyyyyyyyyyy#', '#yyyyyyyyyyyyyy#', '.####yyyyyy####.', '....#yyyyyy#....', '.....##yy##.....', '......#yy#......', '...A..#yy#...A..', '......#yy#......', '.......##.......'] },
  // a spring squeezed between two plates: the compressor
  'fx:COMPRESSOR': { 12: ['.##########.', '#dddddddddd#', '#dddddddddd#', '.##########.', '...#..#..#..', '...#..#..#..', '..#..#..#.#.', '..#..#..#.#.', '.##########.', '#dddddddddd#', '#dddddddddd#', '.##########.'], 16: ['.##############.', '#dddddddddddddd#', '#dddddddddddddd#', '.##############.', '....#..#..#..#..', '....#..#..#..#..', '...#..#..#..#...', '...#..#..#..#...', '...#..#..#..#...', '...#..#..#..#...', '..#..#..#..#....', '.##############.', '#dddddddddddddd#', '#dddddddddddddd#', '#dddddddddddddd#', '.##############.'] },
  // a wave with a lightning-bolt front: the transient shaper
  'fx:TRANSIENT': { 12: ['...#yy#.....', '...#y#......', '..#yy#......', '..#y##.KK...', '.#yyyy#KK.KK', '.#yyyy#KK.KK', '#yyyy#KKKKKK', '.##yy#..KK.K', '..#y#...KK..', '..#y#...KK..', '...#........', '............'], 16: ['.....#yy#.......', '....#yy#........', '....#yy#........', '...#yy#.........', '...#yy#.........', '..#yy###.KK.....', '..#yyyyy#KKKK.KK', '.#yyyyyy#KKKK.KK', '.#yyyyy#KKKKKKKK', '..###y#...KK.KKK', '...#yy#...KK.KK.', '...#y#....KK....', '...#y#....KK....', '...##...........', '..#y#...........', '...#............'] },
  // a rubber stamp and its prints: the same slice again and again
  'rx:STUTTER': { 12: ['....#nn#....', '...#nnnn#...', '....#nn#....', '....#nn#....', '.####nn###..', '#nnnnnnnnn#.', '#nnnnnnnnn#.', '#rrrrrrrrr#.', '.#########..', '............', '.EE..EE..EE.', '.EE..EE..EE.'], 16: ['......#nn#......', '.....#nnnn#.....', '.....#nnnn#.....', '.....#nnnn#.....', '......#nn#......', '..#####nn####...', '.#nnnnnnnnnnn#..', '.#nnnnnnnnnnn#..', '.#nnnnnnnnnnn#..', '.#rrrrrrrrrrr#..', '.#rrrrrrrrrrr#..', '..###########...', '................', '.EEE..EEE...EEE.', '.EEE..EEE...EEE.', '.EEE..EEE...EEE.'] },
  // a snail: it slows to a halt
  'rx:SLOWDOWN': { 16: ['................', '......######....', '.....#nnnnnn#...', '....#nnnnnnnn#..', '...#nnn####nnn#.', '##.##n#nnnnnnn#.', 'ee#een#nnnnnnn#.', '#e#enn#nn#n#nn#.', '#e#enn#nnnn#nn#.', '#e#ennn####nnn#.', '#eee#nnnnnnnn#..', 'eeeeeennnnnnee#.', 'eeeeeeeeeeeeee#.', 'eeeeeeeeeeeeee#.', '##############..', '................'] },
  // a rocket: it winds up and takes off
  'rx:SPEED UP': { 16: ['................', '...........###..', '.........##rrr#.', '........#rrrrr#.', '.......#mmrrrr#.', '......#mbbbrr#..', '.....#mmbbbmr#..', '....#mmmbbbm#...', '...#mmmmmmm#....', '.##mmmmmmm#.....', '#r#mmmmmm#......', 'rrrymmmm#.......', 'rryy#mm#........', '#yyyr##.........', 'yOyrrr#.........', 'Oy#rr#..........'] },
  // a minim: each beat held twice as long
  'rx:HALF TIME': { 16: ['.........##.....', '........#KK#....', '........#KK#....', '........#KK#....', '........#KK#....', '........#KK#....', '........#KK#....', '........#KK#....', '...######KK#....', '..#wwwwwwKK#....', '.#wwwwwwwKK#....', '#www####wKK#....', '#www####www#....', '.#wwwwwwww#.....', '..#wwwwww#......', '...######.......'] },
  // two semiquavers beamed: twice as many beats
  'rx:DOUBLE TIME': { 16: ['.....##########.', '....#KKKKKKKKKK#', '....#KKKKKKKKKK#', '....#KK######KK#', '....#KK######KK#', '....#KKKKKKKKKK#', '....#KKKKKKKKKK#', '....#KK######KK#', '....#KK#....#KK#', '....#KK#....#KK#', '.####KK#.####KK#', '#dddddK##dddddK#', '#dddddK##dddddK#', '#ddddd#.#ddddd#.', '#ddddd#.#ddddd#.', '.#####...#####..'] },
  // a U-turn sign: backwards
  'rx:REVERSE': { 16: ['.....######.....', '....#bbbbbb#....', '...#bbbbbbbb#...', '..#bbWWWWWbbb#..', '.#bbWWWWWWWbbb#.', '#bbbWWbbbWWbbbb#', '#bbbWWbbbWWbbbb#', '#bWWWWWWbWWbbbb#', '#bbWWWWbbWWbbbb#', '#bbbWWbbbWWbbbb#', '#bbbbbbbbWWbbbb#', '.#bbbbbbbWWbbb#.', '..#bbbbbbbbbb#..', '...#bbbbbbbb#...', '....#bbbbbb#....', '.....######.....'] },
  // two playing cards: the slices dealt in another order
  'rx:SHUFFLE': { 16: ['.....##.........', '...##rr#........', '.##rrrrr#.......', '#rrrrr#########.', '#rrrrr#wwwwwww#.', '#rrrrr#wwwwwww#.', '.#rrrr#w.R.R.w#.', '.#rrrr#wRRRRRw#.', '..#rrr#wRRRRRw#.', '..#rrr#w.RRR.w#.', '...#rr#w..R..w#.', '...#rr#wwwwwww#.', '....###wwwwwww#.', '......#wwwwwww#.', '......#wwwwwww#.', '......#########.'] },
  // a record under the needle: back and forth by hand
  'rx:SCRATCH': { 16: ['.............#m#', '...########.#mm#', '..#dddddddd#mm#.', '.#dddGGGGddmm#..', '#ddGGddddGmmd#..', '#ddGdddddmmmd#..', 'ddGddrrrrmmGdd#.', 'ddGddrrrrddGdd#.', 'ddGdrrrWrrdGdd#.', 'ddGddrrrrddGdd#.', 'ddGddrrrrddGdd#.', '#ddGddddddGdd#..', '#ddGGddddGGdd#..', '.#dddGGGGddd#...', '..#dddddddd#....', '...########.....'] },
  // a garden gate: open, shut, open, in time
  'rx:GATE': { 16: ['................', '###..........##.', 'nnn###.##.###nn#', 'nnn#ww#ww#ww#nn#', 'nnn#ww#ww#ww#nn#', 'nnnwwwwwwwwwwnn#', 'nnnwwwwwwwwwwnn#', 'nnn#ww#ww#ww#nn#', 'nnn#ww#ww#ww#nn#', 'nnn#ww#ww#ww#nn#', 'nnnwwwwwwwwwwnn#', 'nnnwwwwwwwwwwnn#', 'nnn#ww#ww#ww#nn#', 'nnn#ww#ww#ww#nn#', 'nnn###.##.###nn#', '###..........##.'] },
  // a wall of bricks rising: the build to the drop
  'rx:BUILD': { 16: ['................', '................', '..........#####.', '.........#rrrrr#', '.........#rrr#r#', '.........#rrr#r#', '.....#####rrr#r#', '.....###########', '....#r#rrrr#rrr#', '....#r#rrrr#rrr#', '#####r#rrrr#rrr#', '################', 'rrr#rrrr#rrrr#r#', 'rrr#rrrr#rrrr#r#', 'rrr#rrrr#rrrr#r#', '###############.'] },
  // a megaphone calling out, the echoes fading
  'rx:ECHO OUT': { 16: ['................', '.......#........', '......#y#.......', '.....#yy#....SS.', '....#yyy#..GG.SS', '####yyyy#KK.GGSS', 'mmmyyyyy#.KKGG.S', 'mmmyyyyy#.KK.G.S', 'mmmyyyyy#.KK.G.S', 'mmmyyyyy#.KKGG.S', '####yyyy#KK.GGSS', '....#yyy#..GG.SS', '.....#yy#....SS.', '......#y#.......', '.......#........', '................'] },
  // a funnel letting a drop through: the filter closes, then the drop
  'rx:FILTER DROP': { 16: ['.############...', '#KKKKKKKKKKKK#..', '.#oooooooooo#...', '..#oooooooo#....', '...#oooooo#.....', '....#oooo#......', '.....#oo#.......', '.....#oo#.......', '.....#oo#.......', '......##........', '......##........', '.....#bb#.......', '....#bbbb#......', '....#bbbb#......', '....#bbbb#......', '.....#bb#.......'] },
  // a robot: the machine remixes by itself
  'rx:AUTO REMIX': { 16: ['......#rr#......', '.....#rrrr#.....', '......#rr#......', '......#dd#......', '..#####dd#####..', '.#mmmmmmmmmmmm#.', '.#mmmmmmmmmmmm#.', '##mmAAAmmAAAmm#.', 'ddmmAAAmmAAAmmd#', 'ddmmmmmmmmmmmmd#', 'ddmmmmmmmmmmmmd#', '##mmm#M#M##mmm#.', '.#mmmmmmmmmmmm#.', '.#mmmmmmmmmmmm#.', '..############..', '................'] },
  // beads spaced evenly round a ring: a Euclidean rhythm
  'mg:EUCLID': { 12: ['....#rr#....', '..##drrd##..', '.#dddrrddd#.', '#rrd####drr#', '#rr#....#rr#', '#rr#....#rr#', '#dd#....#dd#', '#dd##..##dd#', '.#rrr##rrr#.', '.#rrrddrrr#.', '..#rrddrr#..', '...######...'] },
  // a record: the groove of a genre
  'mg:GROOVE': { 12: ['...######...', '..#dddddd#..', '.#ddGGGGdd#.', '#ddGddddGdd#', '#dGddrrddGd#', '#dGdrrrrdGd#', '#dGdrrKrdGd#', '#dGddrrddGd#', '#ddGddddGdd#', '.#ddGGGGdd#.', '..#dddddd#..', '...######...'] },
  // a harp: the notes of a chord one at a time
  'mg:ARP': { 12: ['.###........', '#nnn##......', '#nnnnn##....', '#nn#nnnn##..', '#nn#Z#nnnn#.', '#nn#Z.Z#nn#.', '#nn#Z#Znnn#.', '#nn#Znnnnn#.', '#nnnnnnn##..', '#nnnnn##....', '#nnn##......', '.###........'] },
  // a row of chord cards: a progression
  'mg:PROGRESSION': { 12: ['............', '###.###.###.', 'www#www#www#', 'wOO#wUU#wLL#', 'wOO#wUU#wLL#', 'www#www#www#', 'www#www#www#', 'www#www#www#', 'www#www#www#', 'www#www#www#', '###.###.###.', '............'] },
  // the acid smiley: a 303 line
  'mg:ACID': { 12: ['...######...', '..#yyyyyy#..', '.#yyyyyyyy#.', '#yyy#yy#yyy#', '#yyy#yy#yyy#', '#yyy#yy#yyy#', '#yyyyyyyyyy#', '#y#yyyyyy#y#', '#yy#yyyy#yy#', '.#yy####yy#.', '..#yyyyyy#..', '...######...'] },
  // a songbird: a theme to sing over the chords
  'mg:THEME': { 12: ['............', '.......###..', '....###yyy#.', '.###yyyy#y#.', '#yyyyyyyyyOO', '#yyyyyyyyy#.', '#yyyyyyyy#..', '#yyyYYYyy#..', '.#yyyyyy#...', '.#yyyyyy#...', '..##yy##....', '...###......'] },
  // footprints: transposes the notes to follow the chords
  'mg:FOLLOW': { 12: ['.......K.K..', '..........K.', '.......KKK..', '......KKKKK.', '.......KKKK.', '..K.K..KKK..', '.K......K...', '..KKK.......', '.KKKKK......', '.KKKK.......', '..KKK.......', '...K........'] },
  // a magnet: snaps the notes to the scale
  'mg:SCALE': { 12: ['...######...', '..#rrrrrr#..', '.#rrrrrrrr#.', '#rrrrrrrrrr#', '#rrr####rrr#', '#rrr#..#rrr#', 'rrr#...#rrr#', 'rrr#...#rrr#', 'rrr#...#rrr#', 'm###...#m###', 'mmm#...#mmm#', '###.....###.'] },
  // the chord box: each note becomes a chord
  'mg:CHORD': { 12: ['............', '............', '.##########.', '#n#W#nMnnnn#', '##WWW#SS#SS#', '#n#W#nM#W#n#', '#SS#SS#WWW##', '#n#W#nM#W#n#', '##WWW#SS#SS#', '#n#W#nMnnnn#', '.##########.', '............'] },
  // two bells ringing together: a second voice a third away
  'mg:HARMONY': { 12: ['.......###..', '......#ooo#.', '...##.#ooo#.', '..#yy#oooo#.', '.#yyyy#ooo#.', '.#yyyy#oooo#', '.#yyyy#oooo#', '.#yyyy#oooo#', '.#yyyy#####.', '#yyyyyy#.#..', '.######.....', '....#.......'] },
  // a plectrum: the chord strummed
  'mg:STRUM': { 12: ['............', '.##########.', '#rrrrrrrrrr#', '#rrWrrrrrrr#', '.#rrrrrrrr#.', '.#rrrrrrrr#.', '.#rrrrrrrr#.', '..#rrrrrr#..', '...#rrrr#...', '....#rr#....', '.....##.....', '............'] },
  // a ladder: up and down the octaves
  'mg:OCTAVE': { 12: ['.#nn#..#nn#.', '.#nn####nn#.', '.#nnnnnnnn#.', '.#nn####nn#.', '.#nn#..#nn#.', '.#nn####nn#.', '.#nnnnnnnn#.', '.#nn####nn#.', '.#nn#..#nn#.', '.#nn####nn#.', '.#nnnnnnnn#.', '.#nn####nn#.'] },
  // the playground slide: slides and accents, 303 style
  'mg:SLIDE': { 12: ['............', '.#.###......', '#m#qqq#.....', '#m#qqqq#....', '#m#m#qqq#...', '#m#m##qqq#..', '#m#m#.#qqq#.', '#m#m#..#qq##', '#m#m#..#qqqq', '#m#m#...##q#', '#m#m#.....#.', '.#.#........'] },
  // a hammer: how hard each note is struck
  'mg:VELOCITY': { 12: ['.....####...', '....#dddd#..', '....#ddddd#.', '....#dddddd#', '.....####dd#', '.....#n##dd#', '....#nn#.##.', '...#nn#.....', '..#nn#......', '.#nn#.......', '.#n#........', '..#.........'] },
  // a person: loosened, like a human plays
  'mg:HUMANIZE': { 12: ['....####....', '...#ssss#...', '...#ssss#...', '...#ssss#...', '...#ssss#...', '....####....', '...######...', '..#bbbbbb#..', '.#bbbbbbbb#.', '.#bbbbbbbb#.', '.#bbbbbbbb#.', '.##########.'] },
  // scissors: drops notes at random
  'mg:THIN': { 12: ['.#.....#....', '#m#...#m#...', '.#m#.#m#....', '..#m#m#.....', '...#m#......', '..#m#m#.....', '.#m###m####.', '#rrrr##rrrr#', '#r##r##r##r#', '#r##r##r##r#', '#rrrr##rrrr#', '.####..####.'] },
  // two drumsticks, beating fast: notes into rolls
  'mg:ROLL': { 12: ['......E..E..', '.......##E.E', '......#nn#..', '.....#nn###.', '....#nn##nn#', '...#nn##nnn#', '..#nnn#nnn#.', '..#nn#nnn#..', '.#nn#nnn#...', '#nn#nnn#....', 'nn#nnn#.....', '##.#n#......'] },
  // a bouncing ball, each bounce smaller: notes echoed as notes
  'mg:ECHO': { 12: ['............', '.###........', '#rrr#.......', 'rrrrr#......', 'rrrrr###....', 'rrrrr#rr#...', '#rrr#rrrr#..', '.####rrrr##.', '.....#rr#rr#', '......###rr#', '.........##.', 'GGGGGGGGGGGG'] },
  // a seedling in its pot: the theme develops
  'mg:DEVELOP': { 12: ['.......###..', '..###.#ggg#.', '.#ggg#ggggg#', '#ggggg#ggg#.', '.#gggg####..', '..###g#.....', '...##g###...', '..########..', '..#oooooo#..', '..#oooooo#..', '..#oooooo#..', '...######...'] },
  // a magic wand over a fader: the mix set by itself
  smartmix: { 12: ['.....J......', '..#.JJJ.....', '..#..J...J..', '..#...##....', '..#..#WW#...', '.###.#WWK#J.', '#mmm#.#KK#..', '#mmm#..#KK#.', '.###...#KKK#', '..#.....#KK#', '..#......#KK', '..#......#K#'] },
  // a clean page with a note on it and a plus: a new pattern
  newnotes: { 12: ['.#####......', '#wwwww#.....', '#wwwww##....', '#wwwKw#w#...', '#wwwKK####..', '#wwwKKwwg#..', '#wwwKwwwg##.', '#wKKKwggggg#', '#wKKKwggggg#', '#wwKwwwwg##.', '#wwwwwwww#..', '.########...'] },
  // the wavetable cube and an arrow out of it: open the table
  opentable: { 12: ['.......####.', '......#gggg#', '.......#ggg#', '..#####gggg#', '.#ccccggg#g#', '#ccccggg#.#.', '####gggN#...', '#bbbgg#N#...', '#bbbbb#N#...', '#bbbbb##....', '#bbbbb#.....', '.#####......'], 16: ['.........######.', '........#gggggg#', '.........#ggggg#', '..........#gggg#', '...#######ggggg#', '..#ccccccggg#gg#', '.#ccccccggg#.#g#', '#ccccccgggN#..#.', '######gggNN#....', '#bbbbggg#NN#....', '#bbbbbgb#NN#....', '#bbbbbbb#NN#....', '#bbbbbbb#N#.....', '#bbbbbbb##......', '#bbbbbbb#.......', '.#######........'] },
  // three cards stacked in a box: a SUB, a part of a pattern that changes each time round
  sub: { 12: ['.....######.', '....#wwwwww#', '...##wwwwww#', '..#bbbbbbww#', '..#bbbbbbww#', '.##bbbbbbww#', '#ggggggbb##.', '#ggggggbb#..', '#gggggg##...', '#gggggg#....', '#gggggg#....', '.######.....'] },
  // a chip on its legs: a part of the machine
  'bt:chip': { 12: ['..#.##.#.#..', '.#m#mm#m#m#.', '.#m#mm#m#m#.', '#ddddddddd#.', '#ddddddddd#.', '##ddGGGGdd#.', '##ddGGGGdd#.', '#ddddddddd#.', '#ddddddddd#.', '.#m#mm#m#m#.', '.#m#mm#m#m#.', '..#.##.#.#..'], 16: ['...#..#..#..#...', '..#m##m##m##m#..', '..#m##m##m##m#..', '..#m##m##m##m#..', '.#dddddddddddd#.', '.#dddddddddddd#.', '.#dddddddddddd#.', '.##ddGGGGGGddd#.', '.##ddGGGGGGddd#.', '.#dddddddddddd#.', '.#dddddddddddd#.', '.#dddddddddddd#.', '..#m##m##m##m#..', '..#m##m##m##m#..', '..#m##m##m##m#..', '...#..#..#..#...'] },
  // the ISD-88 sound chip: its label striped in the eight track colours
  'bt:isd': { 12: ['..#.##.#.#..', '.#m#mm#m#m#.', '.#m#mm#m#m#.', '#ddddddddd#.', '#ddOLAUQFd#.', '##dOLAUQFd#.', '##dOLAUQFd#.', '#ddddddddd#.', '#ddddddddd#.', '.#m#mm#m#m#.', '.#m#mm#m#m#.', '..#.##.#.#..'], 16: ['...#..#..#..#...', '..#m##m##m##m#..', '..#m##m##m##m#..', '..#m##m##m##m#..', '.#dddddddddddd#.', '.#dddddddddddd#.', '.#ddOZLAUVQFdd#.', '.##dOZLAUVQFdd#.', '.##dOZLAUVQFdd#.', '.#ddOZLAUVQFdd#.', '.#dddddddddddd#.', '.#dddddddddddd#.', '..#m##m##m##m#..', '..#m##m##m##m#..', '..#m##m##m##m#..', '...#..#..#..#...'] },
  // the DSP-88 effects chip: a wave on its label
  'bt:dsp': { 12: ['..#.##.#.#..', '.#m#mm#m#m#.', '.#m#mm#m#m#.', '#ddddddddd#.', '#ddddddddd#.', '##ddAAAAdd#.', '##dAAddAdd#.', '#ddddddAAA#.', '#ddddddddd#.', '.#m#mm#m#m#.', '.#m#mm#m#m#.', '..#.##.#.#..'], 16: ['...#..#..#..#...', '..#m##m##m##m#..', '..#m##m##m##m#..', '..#m##m##m##m#..', '.#dddddddddddd#.', '.#dddddddddddd#.', '.#ddddAAdddddd#.', '.##ddAAAAAdddd#.', '.##dAAdddAdddd#.', '.#dddddddAAAAd#.', '.#dddddddddAAd#.', '.#dddddddddddd#.', '..#m##m##m##m#..', '..#m##m##m##m#..', '..#m##m##m##m#..', '...#..#..#..#...'] },
  // the MXA-88 mixing chip: three faders on its label
  'bt:mxa': { 12: ['..#.##.#.#..', '.#m#mm#m#m#.', '.#m#mm#m#m#.', '#ddddddddd#.', '#ddGdWWdGd#.', '##dGdWWWWd#.', '##dWWdddGd#.', '#ddGddddGd#.', '#ddddddddd#.', '.#m#mm#m#m#.', '.#m#mm#m#m#.', '..#.##.#.#..'], 16: ['...#..#..#..#...', '..#m##m##m##m#..', '..#m##m##m##m#..', '..#m##m##m##m#..', '.#dddddddddddd#.', '.#ddGdWWWdGddd#.', '.#ddGdWWWWWWdd#.', '.##WWWdGdWWWdd#.', '.##WWWdGddGddd#.', '.#ddGddGddGddd#.', '.#ddGddGddGddd#.', '.#dddddddddddd#.', '..#m##m##m##m#..', '..#m##m##m##m#..', '..#m##m##m##m#..', '...#..#..#..#...'] },
  // the 68000: a long chip with many legs (CPU A and CPU B)
  'bt:cpu': { 12: ['............', '.#.##.##.##.', '#m#mm#mm#mm#', '#m#mm#mm#mm#', '#dddddddddd#', '#ddSSSSSSdd#', '#ddSSSSSSdd#', '#dddddddddd#', '#m#mm#mm#mm#', '#m#mm#mm#mm#', '.#.##.##.##.', '............'], 16: ['................', '..#.#.#.#.#.#.#.', '.#m#m#m#m#m#m#m#', '.#m#m#m#m#m#m#m#', '.#m#m#m#m#m#m#m#', '#dddddddddddddd#', '#dddddddddddddd#', '##ddSSSSSSSSddd#', '##ddSSSSSSSSddd#', '#dddddddddddddd#', '#dddddddddddddd#', '.#m#m#m#m#m#m#m#', '.#m#m#m#m#m#m#m#', '..#.#.#.#.#.#.#.', '................', '................'] },
  // the VDP-88: a monitor with a picture on it
  'bt:vdp': { 12: ['.##########.', '#mmmmmmmmmm#', '#mKKKKKKKKm#', '#mKKKKKKKKm#', '#mKOLLUQQKm#', '#mKOLLUQQKm#', '#mKKKKKKKKm#', '#mmmmmmmmmm#', '#mmmmmmmmmm#', '.###mmmm###.', '.#mmmmmmmm#.', '.#mmmmmmmm#.'], 16: ['.##############.', '#mmmmmmmmmmmmmm#', '#mmmmmmmmmmmmmm#', '#mmKKKKKKKKKKmm#', '#mmKKKKKKKKKKmm#', '#mmKOOLLUUQQKmm#', '#mmKOOLLUUQQKmm#', '#mmKOOLLUUQQKmm#', '#mmKKKKKKKKKKmm#', '#mmKKKKKKKKKKmm#', '#mmmmmmmmmmmmmm#', '#mmmmmmmmmmmmmm#', '.####mmmmmm####.', '...##mmmmmm##...', '..#mmmmmmmmmm#..', '...##########...'] },
  // the IO-88: a MIDI socket, five pins round a hole
  'bt:io': { 12: ['...######...', '..#mmmmmm#..', '.#mmmKKmmm#.', '#mmKWKWKWmm#', '#mmKKKKKKmm#', '#mKKKKKKKKm#', '#mKWKKKKKWm#', '#mmKKKKKKmm#', '#mmKKKKKKmm#', '.#mmmKKmmm#.', '..#mmmmmm#..', '...######...'], 16: ['.....######.....', '....#mmmmmm#....', '...#mmmmmmmm#...', '..#mmmKWKKmmm#..', '.#mmKWKKKKWKmm#.', '#mmmKKKKKKKKmmm#', '#mmKKKKKKKKKKmm#', '#mmWKKKKKKKWKmm#', '#mmKKKKKKKKKKmm#', '#mmKKKKKKKKKKmm#', '#mmmKKKKKKKKmmm#', '.#mmKKKGGKKKmm#.', '..#mmmKKKKmmm#..', '...#mmmmmmmm#...', '....#mmmmmm#....', '.....######.....'] },
  // the FDC-88: a 3.5-inch drive, its slot, its button and its lamp
  'bt:fdc': { 12: ['............', '............', '############', 'mmmmmmmmmmmm', 'm#########mm', 'm#########mm', 'mmmmmmmmmmmm', 'mmLmmmmGGGmm', 'mmmmmmmmmmmm', '############', '............', '............'], 16: ['................', '................', '................', '###############.', 'mmmmmmmmmmmmmmm#', 'mmmmmmmmmmmmmmm#', 'mm############m#', 'mmmmmmmmmmmmmmm#', 'mmmmmmmmmmmmmmm#', 'mmmLmmmmmmGGGmm#', 'mmmmmmmmmmmmmmm#', 'mmmmmmmmmmmmmmm#', '###############.', '................', '................', '................'] },
  // the engine: an expansion card, its chips and its gold fingers
  'bt:engine': { 12: ['.##########.', '#gggggggggg#', '#gggggggggg#', '#gKKKggKKKg#', '#gKKKggKKKg#', '#gKKKgggggg#', '#gggggggggg#', '#gggggggggg#', '#gggggggggg#', '.#y##y##y##.', '.#y##y##y##.', '..########..'], 16: ['................', '.##############.', '#gggggggggggggg#', '#gggggggggggggg#', '#ggKKKKggKKKKgg#', '#ggKKKKggKKKKgg#', '#ggKKKKggKKKKgg#', '#ggKKKKgggggggg#', '#gggggggggggggg#', '#ggggggggDDDDgg#', '#gggggggggggggg#', '#gggggggggggggg#', '.##y#y#y#y#y###.', '..#y#y#y#y#y##..', '...##########...', '................'] },
  // the audio out: a loudspeaker in its cabinet
  'bt:audio': { 12: ['.#nnnnnnnn#.', '.#nnnnnnnn#.', '.#nnnddnnn#.', '.#nnnddnnn#.', '.#nnnnnnnn#.', '.#nnddddnn#.', '.#nddmmddn#.', '.#nddmmddn#.', '.#nddmmddn#.', '.#nnddddnn#.', '.#nnnnnnnn#.', '.#nnnnnnnn#.'], 16: ['.#nnnnnnnnnnn#..', '.#nnnnnnnnnnn#..', '.#nnnnnddnnnn#..', '.#nnnnddddnnn#..', '.#nnnnddddnnn#..', '.#nnnnnddnnnn#..', '.#nnnnddddnnn#..', '.#nnnddddddnn#..', '.#nndddmmdddn#..', '.#nnddmmmmddn#..', '.#nnddmmmmddn#..', '.#nndddmmdddn#..', '.#nnnddddddnn#..', '.#nnnnddddnnn#..', '.#nnnnnnnnnnn#..', '..###########...'] },
  // the sample ROM: a cartridge with a sound wave on its label
  'bt:srom': { 12: ['.#########..', '#bbbbbbbbb#.', '#bWWWWWWWW#.', '#bWWUUWWWW#.', '#bWWUUWUUW#.', '#bWUUUWUUU#.', '#bWWWUUUWW#.', '#bbbbbbbbb#.', '#bbbbbbbbb#.', '#bbb####bb#.', '.#bbbbbbbb#.', '..########..'], 16: ['..############..', '.#bbbbbbbbbbbb#.', '.#bbbbbbbbbbbb#.', '.#bWWWWWWWWWWb#.', '.#bWWWWWWWWWWb#.', '.#bWWUUWWWWWWb#.', '.#bWWUUUWUUUWb#.', '.#bWUUWUWUWUUb#.', '.#bWWWWUUUWWWb#.', '.#bWWWWWWWWWWb#.', '.#bbbbbbbbbbbb#.', '.#bbbbbbbbbbbb#.', '.#bbb######bbb#.', '.#bbbbbbbbbbb#..', '..#bbbbbbbbb#...', '...#########....'] },
  // the wavetable ROM: a cartridge with three waves stacked on its label
  'bt:trom': { 12: ['.#########..', '#ggggggggg#.', '#gWWWWWWWW#.', '#gWWWXWWXW#.', '#gWWXXWXXW#.', '#gWWXXXWXW#.', '#gWXWXWWXW#.', '#ggggggggg#.', '#ggggggggg#.', '#ggg####gg#.', '.#gggggggg#.', '..########..'], 16: ['..############..', '.#gggggggggggg#.', '.#gggggggggggg#.', '.#gWWWWWWWWWWg#.', '.#gWWWWXWWXWWg#.', '.#gWWWXXWXXWWg#.', '.#gWWWXXWXXWWg#.', '.#gWWXWXXWXWWg#.', '.#gWXWWXWWXWWg#.', '.#gWWWWWWWWWWg#.', '.#gggggggggggg#.', '.#gggggggggggg#.', '.#ggg######ggg#.', '.#ggggggggggg#..', '..#ggggggggg#...', '...#########....'] },
  // DMAOS: the system disk, a blue floppy labelled with the badge
  'bt:os': { 12: ['.##########.', '#bbmmmKmbbb#', '#bbmmmKmbbb#', '#bbmmmKmbbb#', '#bbbbbbbbbb#', '#bbbbbbbbbb#', '#bWWWWWWWWb#', '#bWOLWUQWWb#', '#bWOLWUQWWb#', '#bWWWWWWWWb#', '#bbbbbbbbbb#', '.##########.'], 16: ['.##############.', '#bbbmmmmmmmbbbb#', '#bbbmmmmKKmbbbb#', '#bbbmmmmKKmbbbb#', '#bbbmmmmKKmbbbb#', '#bbbmmmmmmmbbbb#', '#bbbbbbbbbbbbbb#', '#bbbbbbbbbbbbbb#', '#bbWWWWWWWWWWbb#', '#bbWOWLWUWQWWbb#', '#bbWOWLWUWQWWbb#', '#bbWOWLWUWQWWbb#', '#bbWWWWWWWWWWbb#', '#bbWWWWWWWWWWbb#', '#bbbbbbbbbbbbbb#', '.##############.'] },
  // a song: a red floppy with a note on its label
  'bt:song': { 12: ['.##########.', '#rrmmmKmrrr#', '#rrmmmKmrrr#', '#rrmmmKmrrr#', '#rrrrrrrrrr#', '#rrrrrrrrrr#', '#rWWWWWWWWr#', '#rWWWWKWWWr#', '#rWWKKKWWWr#', '#rWWKKWWWWr#', '#rrrrrrrrrr#', '.##########.'], 16: ['.##############.', '#rrrmmmmmmmrrrr#', '#rrrmmmmKKmrrrr#', '#rrrmmmmKKmrrrr#', '#rrrmmmmKKmrrrr#', '#rrrmmmmmmmrrrr#', '#rrrrrrrrrrrrrr#', '#rrrrrrrrrrrrrr#', '#rrWWWWWWWWWWrr#', '#rrWWWWWKKKWWrr#', '#rrWWWWWKWWWWrr#', '#rrWWWKKKWWWWrr#', '#rrWWWKKWWWWWrr#', '#rrWWWWWWWWWWrr#', '#rrrrrrrrrrrrrr#', '.##############.'] },
  // the sounds and kits: a row of piano keys
  'bt:sounds': { 12: ['............', '############', 'wKKwKwwwKKww', 'wKKwKwwwKKww', 'wKKwKwwwKKww', 'wKKwKwwwKKww', 'wKKwKwwwKKww', 'ww#w#wwww#ww', 'ww#w#wwww#ww', 'ww#w#wwww#ww', '############', '............'], 16: ['................', '................', '###############.', 'wwKKwKKww#wKKww#', 'wwKKwKKww#wKKww#', 'wwKKwKKww#wKKww#', 'wwKKwKKww#wKKww#', 'wwKKwKKww#wKKww#', 'wwKKwKKww#wKKww#', 'www#ww#ww#ww#ww#', 'www#ww#ww#ww#ww#', 'www#ww#ww#ww#ww#', 'www#ww#ww#ww#ww#', '###############.', '................', '................'] },
  // the effects: a stomp box, its footswitch and its lamp
  'bt:effects': { 12: ['.#########..', '#rrrrrrrrr#.', '#rrrrrrrrr#.', '#rrKKKKKKr#.', '#rrKKKEKKr#.', '#rrrrrrrrr#.', '#rrrrrrrrr#.', '#rrrrmmrrr#.', '#rrrmmmmrr#.', '#rrrrmmrrr#.', '#rrrrrrrrr#.', '.#########..'], 16: ['................', '..############..', '.#rrrrrrrrrrrr#.', '.#rrrrrrrrrrrr#.', '.#rrKKKKKKKKrr#.', '.#rrKKKEKKKKrr#.', '.#rrKKKKKKKKrr#.', '.#rrrrrrrrrrrr#.', '.#rrrrrrrrrrrr#.', '.#rrrrmmmmrrrr#.', '.#rrrrmmmmrrrr#.', '.#rrrrmmmmrrrr#.', '.#rrrrmmmmrrrr#.', '.#rrrrrrrrrrrr#.', '.#rrrrrrrrrrrr#.', '..############..'] },
  // the grooves: a strip of eight steps, some lit
  'bt:grooves': { 12: ['............', '............', '.###.###.##.', '#odd#ood#od#', '#odd#ood#od#', '#odd#ood#od#', '#odd#ood#od#', '#odd#ood#od#', '#odd#ood#od#', '.###.###.##.', '............', '............'], 16: ['................', '................', '................', '.#.#.####.#.#.#.', '#o#d#dooo#d#o#d#', '#o#d#dooo#d#o#d#', '#o#d#dooo#d#o#d#', '#o#d#dooo#d#o#d#', '#o#d#dooo#d#o#d#', '#o#d#dooo#d#o#d#', '#o#d#dooo#d#o#d#', '#o#d#dooo#d#o#d#', '.#.#.####.#.#.#.', '................', '................', '................'] },
  // the start-up screen: a monitor showing the badge, its eight bars
  'bt:boot': { 12: ['.##########.', '#mmmmmmmmmm#', '#mKKKKKKKKm#', '#mKOLAUQFKm#', '#mKOLAUQFKm#', '#mKOLAUQFKm#', '#mKOLAUQFKm#', '#mmmmmmmmmm#', '#mmmmmmmmmm#', '.###mmmm###.', '.#mmmmmmmm#.', '.#mmmmmmmm#.'], 16: ['.##############.', '#mmmmmmmmmmmmmm#', '#mmmmmmmmmmmmmm#', '#mmKKKKKKKKKKmm#', '#mmKOZLAUVQFKmm#', '#mmKOZLAUVQFKmm#', '#mmKOZLAUVQFKmm#', '#mmKOZLAUVQFKmm#', '#mmKOZLAUVQFKmm#', '#mmKKKKKKKKKKmm#', '#mmmmmmmmmmmmmm#', '#mmmmmmmmmmmmmm#', '.####mmmmmm####.', '...##mmmmmm##...', '..#mmmmmmmmmm#..', '...##########...'] },
  // VOICE: a ribbon microphone, its grille and its stand
  'ex:voice': { 16: ['.....######.....', '....#mmmmmm#....', '....#WWmmmm#....', '...#GGGGGGGm#...', '...#mmmmmmmm#...', '...#GGGGGGGm#...', '...#mmmmmmmm#...', '...#GGGGGGGm#...', '...#mmmmmmmm#...', '....GGGGGGG#....', '....#mmmmmm#....', '.....##dd##.....', '....###dd###....', '...#dddddddd#...', '...#dddddddd#...', '....########....'], 32: ['.............######.............', '...........##mmmmmm##...........', '..........#mmmmmmmmmm#..........', '.........#mmmmmmmmmmmm#.........', '........#mWWWWmmmmmmmmm#........', '........#mWWWWmmmmmmmmm#........', '.......#mGGGGGGGGGGGGGGm#.......', '.......#mmmmmmmmmmmmmmmm#.......', '......#mmmmmmmmmmmmmmmmmm#......', '......#mmmmmmmmmmmmmmmmmm#......', '......#mmGGGGGGGGGGGGGGmm#......', '......#mmmmmmmmmmmmmmmmmm#......', '......#mmmmmmmmmmmmmmmmmm#......', '......#mmmmmmmmmmmmmmmmmm#......', '......#mmGGGGGGGGGGGGGGmm#......', '......#mmmmmmmmmmmmmmmmmm#......', '.......#mmmmmmmmmmmmmmmm#.......', '.......#mmmmmmmmmmmmmmmm#.......', '........#GGGGGGGGGGGGGG#........', '........#mmmmmmmmmmmmmm#........', '.........#mmmmmmmmmmmm#.........', '..........#mmmmmmmmmm#..........', '...........##mddddm##...........', '.............#dddd#.............', '.............#dddd#.............', '.............#dddd#.............', '........######dddd######........', '.......#dddddddddddddddd#.......', '.......#dddddddddddddddd#.......', '.......#dddddddddddddddd#.......', '.......#dddddddddddddddd#.......', '........################........'] },
  // TABLE: three wave cards fanned out
  'ex:table': { 16: ['......#########.', '.....#wwwwwwwww#', '.....#wwGGGGGGw#', '...###wwwwwwwww#', '..#wwwwwwwwwwww#', '..#wwGGGGGGGwww#', '.##wwwwwwwwwwww#', '#wwwwwwwwwwwwww#', '#wwwwwwwwwww###.', '#wwXXXXwwwww#...', '#wwXwwXwwwww#...', '#wXXwwXXww##....', '#wwwwwwXww#.....', '#wwwwwwXXX#.....', '#wwwwwwwww#.....', '.#########......'], 32: ['................................', '............##################..', '...........#wwwwwwwwwwwwwwwwww#.', '...........#wwwwwwwwwwwwwwwwww#.', '...........#wwwwGGGGGGGGGGGGww#.', '...........#wwwwGGGGGGGGGGGGww#.', '...........#wwwwwwwwwwwwwwwwww#.', '.......#####wwwwwwwwwwwwwwwwww#.', '......#wwwwwwwwwwwwwwwwwwwwwww#.', '......#wwwwwwwwwwwwwwwwwwwwwww#.', '......#wwwGGGGGGGGGGGGGGwwwwww#.', '......#wwwGGGGGGGGGGGGGGwwwwww#.', '......#wwwwwwwwwwwwwwwwwwwwwww#.', '..#####wwwwwwwwwwwwwwwwwwwwwww#.', '.#wwwwwwwwwwwwwwwwwwwwwwwwwwww#.', '.#wwwwwwwwwwwwwwwwwwwwwwwwwwww#.', '.#wwwwwwwwwwwwwwwwwwwwwww#####..', '.#wwwwwwwwwwwwwwwwwwwwwww#......', '.#wwwwwXXXXwwwwwwwwwwwwww#......', '.#wwwwXXXXXXwwwwwwwwwwwww#......', '.#wwwXXXwwXXwwwwwwwwwwwww#......', '.#wwwXXwwwwXXwwwwwwwwwwww#......', '.#wwXXwwwwwXXwwwwwww#####.......', '.#wwXXwwwwwwXXwwwwww#...........', '.#wwwwwwwwwwXXwwwwXw#...........', '.#wwwwwwwwwwwXXwwXXw#...........', '.#wwwwwwwwwwwXXXXXXw#...........', '.#wwwwwwwwwwwwXXXXww#...........', '.#wwwwwwwwwwwwwwwwww#...........', '.#wwwwwwwwwwwwwwwwww#...........', '..##################............', '................................'] },
  // CUBE: the wavetable cube, its lattice of frames at the corners
  'ex:cube': { 16: ['.....##########.', '....#cccccccccb#', '...#cccJcccccJb#', '..#cccccccccbbb#', '.#cccccccccbbbb#', '#gggggggggbbbbb#', '#gJgggggJgbbbbb#', '#gggggggggbbbbb#', '#gggggggggbbbbb#', '#ggggJggggbbbbb#', '#gggggggggbbbb#.', '#gggggggggbbbJ..', '#gggggggggbb#...', '#gJgggggJgb#....', '#ggggggggg#.....', '.#########......'], 32: ['................................', '...........###################..', '..........#ccccccccccccccccccb#.', '.........#ccccccccccccccccccbb#.', '........#cccccJJccccccccccJJbb#.', '......##ccccccJJccccccccccJJbb#.', '.....#ccccccccccccccccccbbbbbb#.', '....#ccccccccccccccccccbbbbbbb#.', '...#ccccccccccccccccccbbbbbbbb#.', '..#ccccccccccccccccccbbbbbbbbb#.', '.#ggggggggggggggggggbbbbbbbbbb#.', '.#ggggggggggggggggggbbbbbbbbbb#.', '.#ggJJggggggggggJJggbbbbbbbbbb#.', '.#ggJJggggggggggJJggbbbbbbbbbb#.', '.#ggggggggggggggggggbbbbbbbbbb#.', '.#ggggggggggggggggggbbbbbbbbbb#.', '.#ggggggggggggggggggbbbbbbbbbb#.', '.#ggggggggggggggggggbbbbbbbbbb#.', '.#ggggggggggggggggggbbbbbbbbbb#.', '.#ggggggggJJggggggggbbbbbbbbbb#.', '.#ggggggggJJggggggggbbbbbbbbb#..', '.#ggggggggggggggggggbbbbbbbb#...', '.#ggggggggggggggggggbbbbbbJJ....', '.#ggggggggggggggggggbbbbbbJJ....', '.#ggggggggggggggggggbbbbb#......', '.#ggggggggggggggggggbbbb#.......', '.#ggJJggggggggggJJggbbb#........', '.#ggJJggggggggggJJggbb#.........', '.#ggggggggggggggggggb#..........', '.#gggggggggggggggggg#...........', '..##################............', '................................'] },
  // SUBS: a box inside a box inside a box, a pattern within a pattern
  'ex:subs': { 16: ['.##############.', '#oooooooooooooo#', '#oooooooooooooo#', '#ooyyyyyyyyyooo#', '#ooyyyyyyyyyooo#', '#ooyyyyyyyyyooo#', '#ooyyyrrrryyooo#', '#ooyyyrrrryyooo#', '#ooyyyrrrryyooo#', '#ooyyyrrrryyooo#', '#ooyyyyyyyyyooo#', '#ooyyyyyyyyyooo#', '#oooooooooooooo#', '#oooooooooooooo#', '#oooooooooooooo#', '.##############.'], 32: ['................................', '..############################..', '.#oooooooooooooooooooooooooooo#.', '.#oooooooooooooooooooooooooooo#.', '.#oooooooooooooooooooooooooooo#.', '.#oooooooooooooooooooooooooooo#.', '.#oooooooooooooooooooooooooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooyyyyyrrrrrrrryyyyyooooo#.', '.#oooooyyyyyrrrrrrrryyyyyooooo#.', '.#oooooyyyyyrrrrrrrryyyyyooooo#.', '.#oooooyyyyyrrrrrrrryyyyyooooo#.', '.#oooooyyyyyrrrrrrrryyyyyooooo#.', '.#oooooyyyyyrrrrrrrryyyyyooooo#.', '.#oooooyyyyyrrrrrrrryyyyyooooo#.', '.#oooooyyyyyrrrrrrrryyyyyooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooyyyyyyyyyyyyyyyyyyooooo#.', '.#oooooooooooooooooooooooooooo#.', '.#oooooooooooooooooooooooooooo#.', '.#oooooooooooooooooooooooooooo#.', '.#oooooooooooooooooooooooooooo#.', '.#oooooooooooooooooooooooooooo#.', '..############################..', '................................'] },
  // MANGLES: a laundry mangle, two rollers in a frame and the crank to turn them
  'ex:mangles': { 16: ['..............##', '..##.......###mm', '.#nn#######nn#mm', '.#nwwwwwwwwwn#mm', '#wwwwwwwwwwwwmmm', '.#nwwwwwwwwwnmm#', '.#nn#######nn##.', '.#nn#######nn#..', '.#nwwwwwwwwwn#..', '#wwwwwwwwwwwww#.', '.#nwwwwwwwwwn#..', '.#nn#######nn#..', '.#nn#######nn#..', '#nnnnnnnnnnnnn#.', '#nnnnnnnnnnnnn#.', '.#############..'], 32: ['................................', '................................', '.............................##.', '....####..............####..#mm#', '...#nnnn#............#nnnn#.#mm#', '...#nnnn##############nnnn#.#mm#', '...#nnnnwwwwwwwwwwwwwwnnnn#.#mm#', '...#wwwwwwwwwwwwwwwwwwwwww#.#mm#', '..#wwwwwwwwwwwwwwwwwwwwwwww##mm#', '..#wwwwwwwwwwwwwwwwwwwwwwwmmmmm#', '...#wwwwwwwwwwwwwwwwwwwwwwmmmm#.', '...#nnnnwwwwwwwwwwwwwwnnnn####..', '...#nnnn##############nnnn#.....', '...#nnnn#............#nnnn#.....', '...#nnnn#............#nnnn#.....', '...#nnnn##############nnnn#.....', '...#nnnnwwwwwwwwwwwwwwnnnn#.....', '...#wwwwwwwwwwwwwwwwwwwwww#.....', '..#wwwwwwwwwwwwwwwwwwwwwwww#....', '..#wwwwwwwwwwwwwwwwwwwwwwww#....', '...#wwwwwwwwwwwwwwwwwwwwww#.....', '...#nnnnwwwwwwwwwwwwwwnnnn#.....', '...#nnnn##############nnnn#.....', '...#nnnn#............#nnnn#.....', '...#nnnn#............#nnnn#.....', '...#nnnn#............#nnnn#.....', '..##nnnn##############nnnn##....', '.#nnnnnnnnnnnnnnnnnnnnnnnnnn#...', '.#nnnnnnnnnnnnnnnnnnnnnnnnnn#...', '.#nnnnnnnnnnnnnnnnnnnnnnnnnn#...', '.#nnnnnnnnnnnnnnnnnnnnnnnnnn#...', '..##########################....'] },
  // CHORDS: three notes stacked on one stem
  'ex:chords': { 16: ['........##......', '.......#vv#.....', '....####vv#.....', '...#vvvvvv#.....', '..#vvvvvvv#.....', '...#vvvvvv#.....', '....####vv#.....', '...#vvvvvv#.....', '..#vvvvvvv#.....', '...#vvvvvv#.....', '....####vv#.....', '...#vvvvvv#.....', '..#vvvvvv#......', '...#vvvv#.......', '....####........', '................'], 32: ['................................', '.................###............', '................#vvv#...........', '................#vvv#...........', '................#vvv#...........', '.........######.#vvv#...........', '.......##vvvvvv##vvv#...........', '......#vvvvvvvvvvvvv#...........', '.....#vvvvvvvvvvvvvv#...........', '.....#vvvvvvvvvvvvvv#...........', '......#vvvvvvvvvvvvv#...........', '.......##vvvvvv##vvv#...........', '.........######.#vvv#...........', '.........######.#vvv#...........', '.......##vvvvvv##vvv#...........', '......#vvvvvvvvvvvvv#...........', '.....#vvvvvvvvvvvvvv#...........', '.....#vvvvvvvvvvvvvv#...........', '......#vvvvvvvvvvvvv#...........', '.......##vvvvvv##vvv#...........', '.........######.#vvv#...........', '.........######.#vvv#...........', '.......##vvvvvv##vvv#...........', '......#vvvvvvvvvvvvv#...........', '.....#vvvvvvvvvvvvvv#...........', '.....#vvvvvvvvvvvv##............', '......#vvvvvvvvvv#..............', '.......##vvvvvv##...............', '.........######.................', '................................', '................................', '................................'] },
  // REMIX: a record on a turntable, the arm across it
  'ex:remix': { 16: ['###############.', 'nnnnnnnnnnnnnnn#', 'nnnnnKKKKnnnnmn#', 'nnnKKKKKKKKnnmn#', 'nnKKKGGGGKKKnmn#', 'nnKKGKKKKGKKnmn#', 'nKKGKKrrKKGKKmn#', 'nKKGKrWrrKGKKmn#', 'nKKGKrrrrKGKKmn#', 'nKKGKKrrKKGKmmn#', 'nnKKGKKKKGmmnnn#', 'nnKKKGGGGKKKnnn#', 'nnnKKKKKKKKnnnn#', 'nnnnnKKKKnnnnnn#', 'nnnnnnnnnnnnnnn#', '###############.'], 32: ['................................', '.##############################.', '#nnnnnnnnnnnnnnnnnnnnnnnnnnnnnn#', '#nnnnnnnnnnnnnnnnnnnnnnnnnnnnnn#', '#nnnnnnnnnnKKKKKKnnnnnnnnnnnnnn#', '#nnnnnnnKKKKKKKKKKKKnnnnnnmmnnn#', '#nnnnnnKKKKKKKKKKKKKKnnnnnmmnnn#', '#nnnnnKKKKKKKKKKKKKKKKnnnnmmnnn#', '#nnnnKKKKKGGGGGGGGKKKKKnnnmmnnn#', '#nnnKKKKKGGKKKKKKGGKKKKKnnmmnnn#', '#nnKKKKKGKKKKKKKKKKGKKKKKnmmnnn#', '#nnKKKKGKKKKKKKKKKKKGKKKKnmmnnn#', '#nnKKKGGKKKKrrrrKKKKGGKKKnmmnnn#', '#nKKKKGKKKKrrrrrrKKKKGKKKKmmnnn#', '#nKKKKGKKKrrrrrrrrKKKGKKKKmmnnn#', '#nKKKKGKKKrrrWWrrrKKKGKKKKmmnnn#', '#nKKKKGKKKrrrWWrrrKKKGKKKKmmnnn#', '#nKKKKGKKKrrrrrrrrKKKGKKKKmmnnn#', '#nKKKKGKKKKrrrrrrKKKKGKKmmmnnnn#', '#nnKKKGGKKKKrrrrKKKKGGKmmmmnnnn#', '#nnKKKKGKKKKKKKKKKKKGmmmmnnnnnn#', '#nnKKKKKGKKKKKKKKKKGKmmmKnnnnnn#', '#nnnKKKKKGGKKKKKKGGKKmKKnnnnnnn#', '#nnnnKKKKKGGGGGGGGKKKKKnnnnnnnn#', '#nnnnnKKKKKKKKKKKKKKKKnnnnnnnnn#', '#nnnnnnKKKKKKKKKKKKKKnnnnnnnnnn#', '#nnnnnnnKKKKKKKKKKKKnnnnnnnnnnn#', '#nnnnnnnnnnKKKKKKnnnnnnnnnnnnnn#', '#nnnnnnnnnnnnnnnnnnnnnnnnnnnnnn#', '#nnnnnnnnnnnnnnnnnnnnnnnnnnnnnn#', '.##############################.', '................................'] },
  // SMART MIX: three faders set by themselves, a spark over them
  'ex:smart': { 16: ['............J...', '............J...', '..........JJJJ..', '...#...#...#J...', '..#G#.#G#.#G#...', '..#G#.#G#.#G#...', '..#G###G#.#G#...', '..#G#mmmm##G#...', '..#G#mmmm##G#...', '..#G###G#mmmm#..', '.##G#.#G#mmmm#..', '#mmmm##G###G#...', '#mmmm##G#.#G#...', '.##G#.#G#.#G#...', '..#G#.#G#.#G#...', '...#...#...#....'], 32: ['................................', '........................JJ......', '........................JJ......', '........................JJ......', '.....................JJJJJJJJ...', '.....................JJJJJJJJ...', '........................JJ......', '......##......##......##JJ......', '.....#GG#....#GG#....#GGJJ......', '.....#GG#....#GG#....#GG#.......', '.....#GG#....#GG#....#GG#.......', '.....#GG#....#GG#....#GG#.......', '.....#GG#....#GG#....#GG#.......', '.....#GG#..###GG###..#GG#.......', '.....#GG#.#mmmmmmmm#.#GG#.......', '.....#GG#.#mmmmmmmm#.#GG#.......', '.....#GG#.#mmmmmmmm#.#GG#.......', '.....#GG#.#mmmmmmmm###GG###.....', '.....#GG#..###GG###mmmmmmmm#....', '.....#GG#....#GG#.#mmmmmmmm#....', '.....#GG#....#GG#.#mmmmmmmm#....', '...###GG###..#GG#.#mmmmmmmm#....', '..#mmmmmmmm#.#GG#..###GG###.....', '..#mmmmmmmm#.#GG#....#GG#.......', '..#mmmmmmmm#.#GG#....#GG#.......', '..#mmmmmmmm#.#GG#....#GG#.......', '...###GG###..#GG#....#GG#.......', '.....#GG#....#GG#....#GG#.......', '.....#GG#....#GG#....#GG#.......', '.....#GG#....#GG#....#GG#.......', '......##......##......##........', '................................'] },
  // BAND: a constellation on the night sky, its stars joined
  'ex:band': { 16: ['kkkkkkkkkkkkkkk#', 'kkkkkkkkkkkkkkk#', 'kkkkkkkkkkkkkJk#', 'kkkkkkkkkkkkJWJ#', 'kkkkkkJkkkkkUJk#', 'kkkkkJWJkkkkUkk#', 'kkkkkkJUkkkUkkk#', 'kkkkkUkkUUJUkkk#', 'kkkkkUkkkJWJkkk#', 'kkkkUkkkkkJkkkk#', 'kkkkUkkkkkkkkkk#', 'kkkJkkkkkkkkkkk#', 'kkJWJkkkkkkkkkk#', 'kkkJkkkkkkkkkkk#', 'kkkkkkkkkkkkkkk#', '###############.'], 32: ['.##############################.', '#kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkkkkkkkkkkkkkkkkkkkkkJJkkk#', '#kkkkkkkkkkkkkkkkkkkkkkkkkJJkkk#', '#kkkkkkkkkkkkkkkkkkkkkkkJJWWJJk#', '#kkkkkkkkkkkkkkkkkkkkkkkJJWWJJk#', '#kkkkkkkkkkkJJkkkkkkkkkkkUJJkkk#', '#kkkkkkkkkkkJJkkkkkkkkkkUUJJkkk#', '#kkkkkkkkkJJWWJJkkkkkkkkUUkkkkk#', '#kkkkkkkkkJJWWJJkkkkkkkUUUkkkkk#', '#kkkkkkkkkkUJJUUUkkkkkUUUkkkkkk#', '#kkkkkkkkkkUJJUUUUkkkkUUkkkkkkk#', '#kkkkkkkkkUUUkkkUUUkJJUUkkkkkkk#', '#kkkkkkkkkUUkkkkkUUUJJUkkkkkkkk#', '#kkkkkkkkUUUkkkkkkJJWWJJkkkkkkk#', '#kkkkkkkkUUkkkkkkkJJWWJJkkkkkkk#', '#kkkkkkkkUUkkkkkkkkkJJkkkkkkkkk#', '#kkkkkkkUUUkkkkkkkkkJJkkkkkkkkk#', '#kkkkkkkUUkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkkUUUkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkJJUkkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkJJUkkkkkkkkkkkkkkkkkkkkkk#', '#kkkJJWWJJkkkkkkkkkkkkkkkkkkkkk#', '#kkkJJWWJJkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkJJkkkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkJJkkkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk#', '#kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk#', '.##############################.'] },
  // LO-RES: a portable television, its aerial up
  'ex:lores': { 16: ['................', '...#........#...', '....#......#....', '....#.....#.....', '.##############.', '#nnnnnnnnnnnnnn#', '#nKKKKKKKKnnnnn#', '#nKKKKKKKKnnmmn#', '#nKOOAAQQKnnmmn#', '#nKOOAAQQKnnnnn#', '#nKOOAAQQKnn##n#', '#nKOOAAQQKnnnnn#', '#nKKKKKKKKnn##n#', '#nnnnnnnnnnnnnn#', '#nnnnnnnnnnnnnn#', '.##############.'], 32: ['................................', '......##................##......', '......###..............###......', '.......##.............###.......', '.......###...........###........', '........##...........##.........', '........###.........###.........', '.........##........###..........', '.........###......###...........', '..############################..', '.#nnnnnnnnnnnnnnnnnnnnnnnnnnnn#.', '.#nnnnnnnnnnnnnnnnnnnnnnnnnnnn#.', '.#nnnnnnnnnnnnnnnnnnnnnnnnnnnn#.', '.#nnnKKKKKKKKKKKKKKKKnnnnnnnnn#.', '.#nnnKKKKKKKKKKKKKKKKnnnmmmmnn#.', '.#nnnKKKKKKKKKKKKKKKKnnnmmmmnn#.', '.#nnnKKOOOOAAAAQQQQKKnnnmmmmnn#.', '.#nnnKKOOOOAAAAQQQQKKnnnmmmmnn#.', '.#nnnKKOOOOAAAAQQQQKKnnnnnnnnn#.', '.#nnnKKOOOOAAAAQQQQKKnnnnnnnnn#.', '.#nnnKKOOOOAAAAQQQQKKnnnnnnnnn#.', '.#nnnKKOOOOAAAAQQQQKKnnn####nn#.', '.#nnnKKOOOOAAAAQQQQKKnnn####nn#.', '.#nnnKKOOOOAAAAQQQQKKnnnnnnnnn#.', '.#nnnKKKKKKKKKKKKKKKKnnn####nn#.', '.#nnnKKKKKKKKKKKKKKKKnnn####nn#.', '.#nnnKKKKKKKKKKKKKKKKnnnnnnnnn#.', '.#nnnnnnnnnnnnnnnnnnnnnnnnnnnn#.', '.#nnnnnnnnnnnnnnnnnnnnnnnnnnnn#.', '.#nnnnnnnnnnnnnnnnnnnnnnnnnnnn#.', '..############################..', '................................'] },
  // MIDI: a five-pin plug on its cable
  'ex:midi': { 16: ['.....######.....', '...##mmmmmm##...', '..#mmmmmmmmmm#..', '..#mmKKSKKKmm#..', '.#mmKSKKKKSKmm#.', '.#mmKKKKKKKKmm#.', '.#mmSKKKKKKSmm#.', '.#mmKKKKKKKKmm#.', '.#mmKKKKKKKKmm#.', '.#mmKKKKKKKKmm#.', '..#mmKKKKKKmm#..', '..#mmmmmmmmmm#..', '...##mmmmmm##...', '.....#dddd#.....', '.....#dddd#.....', '.....#dddd#.....'], 32: ['............########............', '..........##mmmmmmmm##..........', '........##mmmmmmmmmmmm##........', '.......#mmmmmmmmmmmmmmmm#.......', '......#mmmmmmmmmmmmmmmmmm#......', '.....#mmmmmmmKKKKKKmmmmmmm#.....', '....#mmmmmmKKKKSSKKKKmmmmmm#....', '....#mmmmmKKKKKSSKKKKKmmmmm#....', '...#mmmmmKSSKKKKKKKKSSKmmmmm#...', '...#mmmmKKSSKKKKKKKKSSKKmmmm#...', '..#mmmmmKKKKKKKKKKKKKKKKmmmmm#..', '..#mmmmKKKKKKKKKKKKKKKKKKmmmm#..', '..#mmmmKKKKKKKKKKKKKKKKKKmmmm#..', '..#mmmmKSSKKKKKKKKKKKKSSKmmmm#..', '..#mmmmKSSKKKKKKKKKKKKSSKmmmm#..', '..#mmmmKKKKKKKKKKKKKKKKKKmmmm#..', '..#mmmmKKKKKKKKKKKKKKKKKKmmmm#..', '..#mmmmmKKKKKKKKKKKKKKKKmmmmm#..', '...#mmmmKKKKKKKKKKKKKKKKmmmm#...', '...#mmmmmKKKKKKKKKKKKKKmmmmm#...', '....#mmmmmKKKKKKKKKKKKmmmmm#....', '....#mmmmmmKKKKKKKKKKmmmmmm#....', '.....#mmmmmmmKKKKKKmmmmmmm#.....', '......#mmmmmmmmmmmmmmmmmm#......', '.......#mmmmmmmmmmmmmmmm#.......', '........##mmmmmmmmmmmm##........', '..........##dddddddd##..........', '...........#dddddddd#...........', '...........#dddddddd#...........', '...........#dddddddd#...........', '...........#dddddddd#...........', '...........#dddddddd#...........'] },
  // FLOPPY: a disk with a picture on its label, a song as a PNG
  'ex:floppy': { 16: ['.##############.', '#dddmmmmmmmdddd#', '#dddmmmmKKmdddd#', '#dddmmmmKKmdddd#', '#dddmmmmKKmdddd#', '#dddmmmmmmmdddd#', '#dddddddddddddd#', '#dddddddddddddd#', '#ddAAAAAAAJAAdd#', '#ddAAAAAAAAAAdd#', '#ddAAAAAADDAAdd#', '#ddAADDADDDAAdd#', '#ddADDDDDDDDAdd#', '#ddDDDDDDDDDDdd#', '#dddddddddddddd#', '.##############.'], 32: ['................................', '..############################..', '.#ddddddmmmmmmmmmmmmmmdddddddd#.', '.#ddddddmmmmmmmmmmmmmmdddddddd#.', '.#ddddddmmmmmmmmKKKKmmdddddddd#.', '.#ddddddmmmmmmmmKKKKmmdddddddd#.', '.#ddddddmmmmmmmmKKKKmmdddddddd#.', '.#ddddddmmmmmmmmKKKKmmdddddddd#.', '.#ddddddmmmmmmmmKKKKmmdddddddd#.', '.#ddddddmmmmmmmmKKKKmmdddddddd#.', '.#ddddddmmmmmmmmmmmmmmdddddddd#.', '.#ddddddmmmmmmmmmmmmmmdddddddd#.', '.#dddddddddddddddddddddddddddd#.', '.#dddddddddddddddddddddddddddd#.', '.#dddddddddddddddddddddddddddd#.', '.#dddddddddddddddddddddddddddd#.', '.#ddddAAAAAAAAAAAAAAAAAAAAdddd#.', '.#ddddAAAAAAAAAAAAAAAJJAAAdddd#.', '.#ddddAAAAAAAAAAAAAAAJJAAAdddd#.', '.#ddddAAAAAAAAAAAAAAAAAAAAdddd#.', '.#ddddAAAAAAAAAAAAADDAAAAAdddd#.', '.#ddddAAAAADDAAAAADDDDAAAAdddd#.', '.#ddddAAAADDDDAAADDDDDAAAAdddd#.', '.#ddddAAADDDDDDADDDDDDDAAAdddd#.', '.#ddddAAADDDDDDDDDDDDDDDAAdddd#.', '.#ddddAADDDDDDDDDDDDDDDDAAdddd#.', '.#ddddADDDDDDDDDDDDDDDDDDAdddd#.', '.#ddddDDDDDDDDDDDDDDDDDDDDdddd#.', '.#dddddddddddddddddddddddddddd#.', '.#dddddddddddddddddddddddddddd#.', '..############################..', '................................'] },
};
const PT = G.POINTERS = {
  // the arrow: point
  arrow: { h: [0, 0], p: ['#............', '.#...........', '#w#..........', '#ww#.........', '#www#........', '#wwww#.......', '#wwwww#......', '#wwwwww#.....', '#wwwwwww#....', '#wwwwwwww#...', '#wwwwwwwww#..', '#wwwwwwwwww#.', '#www#ww####..', '#ww##www#....', '#w#..#ww#....', '.#...#www#...', '......#ww#...', '......#w#....', '.......#.....', '.............'] },
  // a pointing finger: click this
  finger: { h: [6, 0], p: ['......##..........', '.....#ss#.........', '.....#ss#.........', '.....#ss#.........', '.....#ss#.........', '.....#ss###.......', '.....#ss#ss###....', '.....#ss#ss#ss###.', '.....#ss#ss#ss#ss#', '..##.#ss#ss#ss#ss#', '.#ss##ss#ss#ss#ss#', '.#sssssssSssSs#ss#', '..#ssssssssssssSs#', '..#ssssssssssssss#', '...#sssssssssssss#', '...#sssssssssssss#', '....#ssssssssssss#', '.....#ssssssssss#.', '.....#ssssssssss#.', '.....#WWWWWWWWWW#.', '....#WWWWWWWWWWWW#', '.....############.'] },
  // an open hand: drag to pan
  hand: { h: [9, 9], p: ['.......##.##........', '......#ss#ss#.......', '....###ss#ss###.....', '...#ss#ss#ss#ss#....', '...#ss#ss#ss#ss#....', '...#ss#ss#ss#ss#....', '...#ss#ss#ss#ss#....', '.###ss#ss#ss#ss#....', '#ss#ss#ss#ss#ss#....', '#ss#ss#ss#ss#ss#....', '#ssssssssssssss#....', '.#sssssssssssss#....', '.#sssssssssssss#....', '..#ssssssssssss#....', '...#sssssssssss#....', '...#sssssssssss#....', '....#sssssssss#.....', '....#sssssssss#.....', '.....#########......', '....................'] },
  // a closed hand: panning
  grabbing: { h: [9, 9], p: ['....................', '....................', '....................', '....................', '....###########.....', '...#ss#ss#ss#ss#....', '..#sss#ss#ss#sss#...', '..#sss#ss#ss#sss#...', '..#sSSSSSSSSSSSs#...', '..#sssssssssssss#...', '..#sssssssssssss#...', '..#sssssssssssss#...', '..#sssssssssssss#...', '..#sssssssssssss#...', '...##sssssssss##....', '....#sssssssss#.....', '.....#########......', '....................'] },
  // a closed hand with a green plus: dragging a copy
  grabcopy: { h: [9, 9], p: ['........................', '........................', '........................', '........................', '....###########.........', '...#ss#ss#ss#ss#........', '..#sss#ss#ss#sss#.......', '..#sss#ss#ss#sss#.......', '..#sSSSSSSSSSSSs#.......', '..#sssssssssssss#####...', '..#sssssssssssss##gg#...', '..#sssssssssssss##gg#...', '..#sssssssssss###.gg.###', '..#sssssssssss#gggggggg#', '...##sssssssss#gggggggg#', '....#sssssssss###.gg.###', '.....#########...#gg#...', '.................#gg#...', '.................####...', '........................'] },
  // up and down arrows: drag up and down
  ns: { h: [9, 9], p: ['........##........', '.......#ww#.......', '......#wwww#......', '.....#wwwwww#.....', '....#wwwwwwww#....', '.....##wwww##.....', '......#wwww#......', '......#wwww#......', '......#wwww#......', '......#wwww#......', '......#wwww#......', '....###wwww###....', '...#wwwwwwwwww#...', '....#wwwwwwww#....', '.....#wwwwww#.....', '......#wwww#......', '.......#ww#.......', '........##........'] },
  // left and right arrows: drag across
  ew: { h: [9, 9], p: ['..................', '..................', '..................', '............#.....', '....#......#w#....', '...#w#.....#ww#...', '..#ww#######www#..', '.#wwwwwwwwwwwwww#.', '#wwwwwwwwwwwwwwww#', '#wwwwwwwwwwwwwwww#', '.#wwwwwwwwwwwwww#.', '..#ww#######www#..', '...#w#.....#ww#...', '....#......#w#....', '............#.....', '..................', '..................', '..................'] },
  // the text beam: type here
  beam: { h: [4, 8], p: ['#########', '#www#www#', '###www###', '..##w##..', '...#w#...', '...#w#...', '...#w#...', '...#w#...', '...#w#...', '...#w#...', '...#w#...', '...#w#...', '...#w#...', '..##w##..', '###www###', '#www#www#', '#########', '.........'] },
  // a pencil: draw
  pencil: { h: [1, 16], p: ['.............##ppp', '............##pppp', '...........##ppppp', '..........##mpppp#', '.........##ymppp##', '........##yymmm##.', '.......##yyyyy##..', '......##yyyyy##...', '.....##yyyyy##....', '....##yyyyy##.....', '...##yyyyy##......', '..##nyyyy##.......', '..#nnyyy##........', '..#nnnn##.........', '.##nnn##..........', '##Knn##...........', '#KKK##............', '#####.............'] },
  // an eraser: rub out
  eraser: { h: [1, 12], p: ['..................', '....#############.', '...##pppppppbbbb#.', '..##pppppppbbbb##.', '.##pppppppbbbb##..', '##pppppppbbbb##...', '##############....', '#pppppppp#bbb#....', '#pppppppp#bbb#....', '#pppppppp#bbb#....', '#pppppppp#bbb#....', '#pppppppp#bbb#....', '##############....', '..................', '..................', '..................'] },
  // a target: click a frame to aim at it
  bullseye: { h: [9, 9], p: ['.......#####.......', '.....##rrrrr##.....', '...##rrrrrrrrr##...', '..#rrrrWWWWWrrrr#..', '..#rrWWWWWWWWWrr#..', '.#rrWWWrrrrrWWWrr#.', '.#rrWWrrrrrrrWWrr#.', '#rrWWrrrWWWrrrWWrr#', '#rrWWrrWWWWWrrWWrr#', '#rrWWrrWWKWWrrWWrr#', '#rrWWrrWWWWWrrWWrr#', '#rrWWrrrWWWrrrWWrr#', '.#rrWWrrrrrrrWWrr#.', '.#rrWWWrrrrrWWWrr#.', '..#rrWWWWWWWWWrr#..', '..#rrrrWWWWWrrrr#..', '...##rrrrrrrrr##...', '.....##rrrrr##.....', '.......#####.......'] },
  // an arrow going round: drag to turn
  rotate: { h: [9, 10], p: ['.........#.........', '........#b##.......', '.....####bbb#......', '....#bbbbbbbb##....', '...#bbbbbbbbbbb#...', '..#bbbbbbbbbb##....', '.#bbbb###bbb#......', '.#bbb#..#b##.......', '.#bbb#...#.........', '.#bbb#..KK...###...', '.#bbb#..KK..#bbb#..', '.#bbb#......#bbb#..', '.#bbb#......#bbb#..', '.#bbbb######bbbb#..', '..#bbbbbbbbbbbb#...', '...#bbbbbbbbbb#....', '....#bbbbbbbb#.....', '.....########......', '...................'] },
  // an hourglass: wait
  wait: { h: [7, 10], p: ['.############.', '#nnnnnnnnnnnn#', '#nnnnnnnnnnnn#', '.#WWWWWWWWWW#.', '..#WWWWWWWW#..', '...#ZZZZZZ#...', '....#ZZZZ#....', '.....#ZZ#.....', '......##......', '......##......', '.....#ZZ#.....', '......ZZ......', '.....#ZZ#.....', '....#WZZW#....', '...#WZZZZW#...', '..#WZZZZZZW#..', '.#WWWWWWWWWW#.', '#nnnnnnnnnnnn#', '#nnnnnnnnnnnn#', '.############.'] },
  // a no-entry sign: not here
  no: { h: [9, 9], p: ['......######......', '....##rrrrrr##....', '...#rrrrrrrrrr#...', '..#rrrrrrrrrrrr#..', '.#rrrrr####rrrrr#.', '.#rrrrrr#..##rrr#.', '#rrrrrrrr#..#rrrr#', '#rrr#rrrrr#..#rrr#', '#rrr##rrrrr#.#rrr#', '#rrr#.#rrrrr##rrr#', '#rrr#..#rrrrr#rrr#', '#rrrr#..#rrrrrrrr#', '.#rrr##..#rrrrrr#.', '.#rrrrr####rrrrr#.', '..#rrrrrrrrrrrr#..', '...#rrrrrrrrrr#...', '....##rrrrrr##....', '......######......'] },
  // a cross: pick a point
  cross: { h: [8, 8], p: ['.......###.......', '.......#w#.......', '.......#w#.......', '.......#w#.......', '.......#w#.......', '.......#w#.......', '.......#w#.......', '#################', '#wwwwww#.#wwwwww#', '#################', '.......#w#.......', '.......#w#.......', '.......#w#.......', '.......#w#.......', '.......#w#.......', '.......#w#.......', '.......###.......'] },
};
// ======================================================================= END GENERATED
G.fxIcon = name => 'fx:' + name;
G.remixIcon = name => 'rx:' + name;
G.mangleIcon = type => I['mg:' + type] ? 'mg:' + type : 'pMangle';

// ======================================================================= drawing an icon
const matCol = (bm, x, y, ch) => { // highlight, face or shade, by where the pixel sits in its material
  const m = G.MAT[ch]; const at = (i, j) => (bm[j] || '')[i] || '.';
  const lo = at(x + 1, y) !== ch || at(x, y + 1) !== ch, hi = at(x - 1, y) !== ch || at(x, y - 1) !== ch;
  return lo && !hi ? m[2] : hi && !lo ? m[0] : lo && hi ? (at(x + 1, y) !== ch && at(x, y + 1) !== ch ? m[2] : m[1]) : m[1];
};
const DIM = new Set(['g5', 'g6', 'g7', 'g8', 'g9']);
// the colour of one cell; a dimmed icon (disabled) is drawn in greys
const cellCol = (bm, x, y, ch, ink, acc, colour, dim) => {
  if (ch === '#') return colour && !dim ? 'black' : ink; // the outline: black round a colour icon; a one-colour glyph is the ink
  if (ch === '+') return acc || ink;
  if (G.MAT[ch]) { const c = matCol(bm, x, y, ch); if (!dim) return c; return c.endsWith('h') ? 'g12' : c.endsWith('l') ? 'g7' : 'g10'; }
  const f = FLAT[ch]; if (!f) return ink;
  return dim ? 'g9' : f;
};
const isColour = bm => bm.some(r => /[a-zA-Z]/.test(r));
// pick the bitmap for a size: the largest that fits, else the smallest
const pick = (ent, size) => {
  if (Array.isArray(ent)) return ent;
  const ns = Object.keys(ent).map(Number).filter(n => ent[n]).sort((a, b) => a - b);
  let n = ns[0]; for (const k of ns) if (k <= size) n = k;
  return ent[n];
};
// an icon at (x, y) in a box size x size (12, 16, 24, 32 ...): whole pixels, centred if it doesn't divide
G.icon = (name, x, y, ink = 'ink', acc = null, size = 12) => {
  const ent = I[name];
  if (!ent) { G.frame(x + size / 4, y + size / 4, size / 2, size / 2, ink); return; } // unknown: a small box, so nothing is ever invisible
  const bm = pick(ent, size), n = bm.length, sc = Math.max(1, Math.floor(size / n)), dim = DIM.has(ink);
  const ox = x + Math.round((size - n * sc) / 2), oy = y + Math.round((size - n * sc) / 2);
  const colour = isColour(bm);
  G.pixmap('i:' + name + '/' + n + '/' + ink + '/' + acc + '/' + sc, n, n, sc, (i, j) => { const ch = bm[j][i]; return ch === '.' ? null : cellCol(bm, i, j, ch, ink, acc, colour, dim); }, ox, oy);
};
G.hasIcon = n => !!I[n];
G.iconSizes = n => { const e = I[n]; return !e ? [] : Array.isArray(e) ? [e.length] : Object.keys(e).map(Number).filter(k => e[k]); };

// ======================================================================= the pointers
// Chunky (two logical pixels a dot), black-outlined, a light face with a highlight edge and a
// shade on the far side, a soft drop shadow; a little colour where the thing has it.
G.pointerCache = {};
// the pointer at (x, y): its hotspot exactly there; dragging turns the open hand into a grab
G.pointer = (name, x, y, dragging = false) => {
  if (dragging && name === 'hand') name = 'grabbing';
  const c = PT[name] || PT.arrow, sc = G.mode === 'lores' ? 1 : 2, x0 = x - c.h[0] * sc, y0 = y - c.h[1] * sc;
  const n = c.p[0].length, m = c.p.length, nm = PT[name] ? name : 'arrow';
  G.alpha(0.3); G.pixmap('ps:' + nm + sc, n, m, sc, (i, j) => c.p[j][i] !== '.' ? 'black' : null, x0 + sc, y0 + sc); G.alpha(1);
  G.pixmap('p:' + nm + sc, n, m, sc, (i, j) => { const ch = c.p[j][i]; return ch === '.' ? null : cellCol(c.p, i, j, ch, 'ink', null, true, false); }, x0, y0);
};
// ======================================================================= line art: waves and algorithms
G.WAVE_FN = {
  SINE: p => Math.sin(p * 2 * Math.PI), TRIANGLE: p => p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4, SAW: p => 1 - 2 * p,
  PULSE: p => p < 0.5 ? 1 : -1, 'TRI&SAW': p => ((p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4) + (1 - 2 * p)) / 2,
  'PULSE&SAW': p => ((p < 0.5 ? 1 : -1) + (1 - 2 * p)) / 2, NOISE: p => Math.sin(p * 91.7) * Math.cos(p * 247.3), METAL: p => Math.sign(Math.sin(p * 2 * Math.PI)) * 0.6 + Math.sign(Math.sin(p * 7.3 * Math.PI)) * 0.4,
};
G.waveArt = (fn, x, y, w, h, c, wd = 1, cycles = 1) => {
  const pts = []; const n = Math.max(8, Math.round(w * 1.5));
  for (let i = 0; i <= n; ++i) { const p = i / n * cycles % 1, v = Math.max(-1, Math.min(1, fn(i / n * cycles % 1 || (i === n ? 0.9999 : 0)))); pts.push([x + i / n * w, y + h / 2 - v * h / 2 * 0.9]); void p; }
  G.poly(pts, c, wd);
};
// an algorithm as a diagram on the pixel grid: modulators above what they modulate, the carriers
// on the output bus at the bottom; a feedback path (FEEDBACK LOOP: D back into A) goes round the
// right side with an arrow. o: {ink, hi, kinds: [operator types, for the box colours], letters}
G.algoArt = (A, x, y, w, h, o = {}) => {
  const ink = o.ink || 'ink', hi = o.hi || 'amber', n = 4, mods = A.mods, out = A.out;
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  // a loop of all four (FEEDBACK LOOP: A into B into C into D, and D back into A): drawn as a ring, so it reads as one;
  // the boxes at the corners, the wires along the sides with an arrow each, the way back in amber
  const cyc = [0, 1, 2, 3].every(i => (mods[i] || []).length === 1) && [0, 1, 2, 3].every(i => mods[(mods[i][0] + 1) % 4] && mods[(mods[i][0] + 1) % 4][0] === mods[i][0]);
  if (cyc) {
    const bw = Math.max(7, Math.min(14, Math.floor(w * 0.3))), bh = Math.max(6, Math.min(10, Math.floor((h - 6) * 0.38))), busY = y + h - 2;
    const P = [[x + 1, y + 1], [x + w - bw - 4, y + 1], [x + w - bw - 4, busY - bh - 4], [x + 1, busY - bh - 4]]; // A B C D, round the square
    const mid = i => [P[i][0] + (bw >> 1), P[i][1] + (bh >> 1)];
    const wire = (a2, b2, c2) => { const [ax, ay] = mid(a2), [bx, by] = mid(b2);
      if (ay === by) { const x0 = Math.min(ax, bx) + (bw >> 1) + 1, x1 = Math.max(ax, bx) - (bw >> 1) - 1; G.line(x0, ay, x1, ay, c2); const tx = bx > ax ? x1 : x0, d = bx > ax ? -1 : 1; G.fill(tx + d, ay - 1, 1, 3, c2); }
      else { const y0 = Math.min(ay, by) + (bh >> 1) + 1, y1 = Math.max(ay, by) - (bh >> 1) - 1; G.line(ax, y0, ax, y1, c2); const ty = by > ay ? y1 : y0, d = by > ay ? -1 : 1; G.fill(ax - 1, ty + d, 3, 1, c2); } };
    wire(0, 1, ink); wire(1, 2, ink); wire(2, 3, ink); wire(3, 0, hi);
    const [dx] = mid(3); G.line(dx, P[3][1] + bh, dx, busY, ink); G.line(dx, busY, x + w - 1, busY, ink); G.fill(x + w - 3, busY - 1, 1, 3, ink);
    for (let i = 0; i < n; ++i) {
      const kind = o.kinds ? o.kinds[i] || 'OFF' : null, on = !kind || kind !== 'OFF';
      G.fill(P[i][0], P[i][1], bw, bh, kind ? (on ? 'op' + kind : 'g9') : out.includes(i) ? hi : ink); G.frame(P[i][0], P[i][1], bw, bh, ink);
      if (o.letters !== false && bw >= 9 && bh >= 8) G.text(P[i][0] + Math.round((bw - G.tw('ABCD'[i], 'small')) / 2), P[i][1] + bh / 2, 'ABCD'[i], ink, 'small');
    }
    return;
  }
  const fwd = [], back = [];
  for (let i = 0; i < n; ++i) for (const m of mods[i] || []) (m < i ? fwd : back).push([m, i]);
  const depth = [0, 0, 0, 0];
  for (let pass = 0; pass < 4; ++pass) for (const [m, i] of fwd) depth[m] = Math.max(depth[m], depth[i] + 1);
  const maxD = Math.max(...depth), rows = maxD + 1, fbRoom = back.length ? 6 : 0;
  const bw = Math.max(7, Math.min(14, Math.floor((w - fbRoom) / 5))), rowH = Math.floor((h - 6) / rows), bh = Math.max(5, Math.min(10, rowH - (rows > 3 ? 2 : 4)));
  const X = [0, 0, 0, 0], Y = [0, 0, 0, 0], uw = w - fbRoom;
  for (let i = 0; i < n; ++i) Y[i] = y + 1 + (maxD - depth[i]) * rowH + Math.floor((rowH - bh) / 2);
  const place = (ids, want) => { // centres wanted, kept apart by a box and a gap, inside the width
    const order = ids.slice().sort((a, b) => want[a] - want[b] || a - b), gap = bw + 3;
    const xs = order.map(i => want[i]);
    for (let k = 1; k < xs.length; ++k) xs[k] = Math.max(xs[k], xs[k - 1] + gap);
    const shift = (xs[0] + xs[xs.length - 1]) / 2 - (order.reduce((s2, i) => s2 + want[i], 0) / order.length);
    order.forEach((i, k) => { X[i] = Math.round(Math.min(x + uw - bw, Math.max(x, xs[k] - shift - bw / 2))); });
  };
  for (let d = 0; d <= maxD; ++d) {
    const ids = [0, 1, 2, 3].filter(i => depth[i] === d), want = {};
    for (const i of ids) {
      const ts = fwd.filter(([m]) => m === i).map(([, t]) => X[t] + bw / 2);
      want[i] = d === 0 || !ts.length ? x + uw * (out.indexOf(i) + 1) / (out.length + 1) : ts.reduce((a, b) => a + b, 0) / ts.length;
      if (d === 0 && out.indexOf(i) < 0) want[i] = x + uw / 2;
    }
    place(ids, want);
  }
  const cx = i => X[i] + (bw >> 1), top = i => Y[i], bot = i => Y[i] + bh - 1;
  // the wires: down from a modulator, across, down into what it modulates
  for (const [m, i] of fwd) {
    const y0 = bot(m) + 1, y1 = top(i) - 1, my = y0 + ((y1 - y0) >> 1);
    if (cx(m) === cx(i)) G.line(cx(m), y0, cx(i), y1, ink);
    else { G.line(cx(m), y0, cx(m), my, ink); G.line(cx(m), my, cx(i), my, ink); G.line(cx(i), my, cx(i), y1, ink); }
  }
  const ring = A.ring === true ? out.filter(i => (mods[i] || []).length) : Array.isArray(A.ring) ? A.ring : [];
  // the feedback path, round the right side, an arrow into the top
  for (const [m, i] of back) {
    const xr = x + w - 2, ym = Y[m] + (bh >> 1), yt = top(i) - 3;
    G.line(X[m] + bw, ym, xr, ym, hi); G.line(xr, ym, xr, yt, hi); G.line(xr, yt, cx(i), yt, hi); G.line(cx(i), yt, cx(i), top(i) - 1, hi);
    G.fill(cx(i) - 1, top(i) - 2, 3, 1, hi);
  }
  // the bus: every carrier down to it, and out
  const busY = y + h - 2, cs = out.map(cx);
  for (const i of out) G.line(cx(i), bot(i) + 1, cx(i), busY, ink);
  if (cs.length) G.line(Math.min(...cs), busY, x + w - 1, busY, ink);
  G.fill(x + w - 3, busY - 1, 1, 3, ink);
  // the operators
  for (let i = 0; i < n; ++i) {
    const kind = o.kinds ? o.kinds[i] || 'OFF' : null, on = !kind || kind !== 'OFF';
    G.fill(X[i], Y[i], bw, bh, kind ? (on ? 'op' + kind : 'g9') : out.includes(i) ? hi : ink);
    G.frame(X[i], Y[i], bw, bh, ink);
    if (o.letters !== false && bw >= 9 && bh >= 8) G.text(X[i] + Math.round((bw - G.tw('ABCD'[i], 'small')) / 2), Y[i] + bh / 2, 'ABCD'[i], ink, 'small');
    if (ring.includes(i)) { G.ring(cx(i), top(i) - 3, 2.5, hi, 1); }
  }
};
})();
