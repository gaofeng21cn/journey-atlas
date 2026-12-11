import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './data.mjs';

let cachedFontCss;

export function loadPosterFontCss() {
  cachedFontCss ||= Promise.all([
    readFile(join(ROOT, 'assets/fonts/manrope/Manrope-Variable.ttf')),
    readFile(join(ROOT, 'assets/fonts/dm-serif-display/DMSerifDisplay-Regular.ttf')),
  ]).then(([manrope, dmSerif]) => [
    `@font-face{font-family:'Manrope';font-style:normal;font-weight:200 800;font-display:block;src:url(data:font/ttf;base64,${manrope.toString('base64')}) format('truetype')}`,
    `@font-face{font-family:'DM Serif Display';font-style:normal;font-weight:400;font-display:block;src:url(data:font/ttf;base64,${dmSerif.toString('base64')}) format('truetype')}`,
  ].join('\n'));
  return cachedFontCss;
}
