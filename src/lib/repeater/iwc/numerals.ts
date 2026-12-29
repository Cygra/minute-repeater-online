import * as T from 'three';
import { trace } from './plate';
import { extrude, type Finish, type Piece } from '../workshop';

// Upright applied figures, in hundredths of a cap height. The narrow one
// keeps the double figures within the railway without shrinking the other digits.
type Glyph = [width: number, outline: string, ...counters: string[]];
const digits: Glyph[] = [
  [97, 'M49 0 C81 0 97 20 97 50 C97 80 80 100 49 100 C17 100 0 80 0 50 C0 20 17 0 49 0',
    'M49 14 C30 14 19 28 19 50 C19 72 30 86 49 86 C68 86 78 73 78 50 C78 28 68 14 49 14'],
  [21, 'M0 8 L15 1 L21 1 L21 99 L6 99 L6 14 L0 14'],
  [93, 'M1 27 C4 8 23 0 46 0 C74 0 91 10 91 29 C91 45 81 52 60 61 L36 71 Q22 77 21 84 L93 84 L93 99 L0 99 C0 76 9 66 34 55 L57 45 Q72 39 72 29 C72 18 61 14 46 14 C30 14 21 20 19 30'],
  [92, 'M1 24 Q9 0 46 0 C73 0 88 11 88 27 Q88 42 71 47 Q92 52 92 71 C92 89 74 100 46 100 Q9 100 0 74 L18 70 Q24 86 46 86 C63 86 73 80 73 70 Q73 55 47 55 L33 55 L33 42 L46 42 Q69 42 69 28 Q69 14 46 14 Q25 14 19 28'],
  [98, 'M0 64 L59 1 L81 1 L81 64 L98 64 L98 78 L81 78 L81 99 L64 99 L64 78 L0 78',
    'M19 64 L64 64 L64 17'],
  [92, 'M9 1 L86 1 L86 16 L23 16 L20 40 Q30 33 50 33 C76 33 92 46 92 66 C92 87 74 100 46 100 Q10 100 0 76 L18 71 Q25 86 46 86 C62 86 73 79 73 66 C73 54 62 47 46 47 Q27 47 18 57 L3 54'],
  [92, 'M89 20 L72 25 Q65 14 49 14 C28 14 19 28 18 47 Q29 35 51 35 C76 35 92 47 92 66 C92 87 74 100 48 100 C17 100 0 84 0 52 C0 20 17 0 49 0 Q79 0 89 20',
    'M47 48 C31 48 20 56 20 67 C20 79 32 87 47 87 C63 87 74 79 74 67 C74 55 63 48 47 48'],
  [88, 'M0 1 L88 1 L88 14 Q47 51 35 99 L14 99 Q26 54 66 17 L0 17'],
  [95, 'M48 0 C73 0 90 10 90 27 Q90 40 74 47 Q95 52 95 71 C95 90 76 100 48 100 C19 100 0 90 0 71 Q0 53 21 47 Q5 40 5 27 C5 10 22 0 48 0',
    'M48 13 Q23 13 23 28 Q23 41 48 41 Q72 41 72 28 Q72 13 48 13',
    'M48 54 Q18 54 18 70 Q18 87 48 87 Q77 87 77 70 Q77 54 48 54'],
  [92, 'M3 80 L20 75 Q27 86 43 86 C64 86 73 72 74 53 Q63 65 41 65 C16 65 0 53 0 34 C0 13 18 0 44 0 C75 0 92 16 92 48 C92 80 75 100 43 100 Q13 100 3 80',
    'M45 52 C61 52 72 44 72 33 C72 21 60 13 45 13 C29 13 18 21 18 33 C18 45 29 52 45 52'],
];

export function numeral(group: Piece, finish: Finish, value: number, x: number, y: number,
                        z: number, height: number, raised: boolean) {
  const glyphs = String(value).split('').map(d => digits[Number(d)]);
  const gap = value === 11 ? 34 : 13;
  const width = glyphs.reduce((w,[advance]) => w+advance+gap,-gap);
  const h = height/100, w = raised ? h : h*.86;
  let left = x-width*w/2;
  for (const [advance, outline, ...counters] of glyphs) {
    const path = (d: string) => trace(d).map(([u,v]) => new T.Vector2(left+u*w,y+(50-v)*h));
    const glyph = new T.Shape(path(outline));
    for (const counter of counters) glyph.holes.push(new T.Path(path(counter)));
    extrude(group,glyph,finish,z,raised ? .105 : .009,raised ? .018 : 0);
    left += (advance+gap)*w;
  }
}
