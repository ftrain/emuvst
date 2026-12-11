// PAINT's brush you pick up, the colour picker and MAGNIFY (docs/STELLATE88.md 43.18): the tools' button glyphs, at 12
// (PAINT is HI-RES's alone for now, so no LO-RES drawing yet). BRUSH a box of dashes round a red ball (that part of
// the picture picked up), PICK an eyedropper (its red rubber bulb, its glass, a drop at its tip), MAGNIFY a
// magnifying glass (a lens of blue glass with a glint, its handle down to the right).
export const icons = {
  pickup: { is: 'a box of dashes round a red ball: pick that part of the picture up as your brush',
    12: P => P.bits(0, 0, [
      '###..##..###',
      '#..........#',
      '#...####...#',
      '...#rrrr#...',
      '..#rWrrrr#..',
      '#.#rrrrrr#.#',
      '#.#rrrrrr#.#',
      '..#rrrrrr#..',
      '...#rrrr#...',
      '#...####...#',
      '#..........#',
      '###..##..###']) },
  dropper: { is: 'an eyedropper, its red rubber bulb up to the right: take the colour under it',
    12: P => P.bits(0, 0, [
      '........###.',
      '.......#rrr#',
      '......#rrrr#',
      '......#rrrr#',
      '.....#S#rr#.',
      '....#WSS##..',
      '...#WWS#....',
      '..#WWW#.....',
      '.#WWW#......',
      '.#WW#.......',
      '.#K#........',
      '..#.........']) },
  magnifier: { is: 'a magnifying glass: see the picture bigger',
    12: P => P.bits(0, 0, [
      '..####......',
      '.#cccc#.....',
      '#cWWccc#....',
      '#cWcccc#....',
      '#cccccc#....',
      '#cccccc#....',
      '.#cccc#.....',
      '..####.##...',
      '.......#B#..',
      '........#B#.',
      '.........#B#',
      '..........##']) },
};
