export const APP_VERSION = '1.0';
export const CONTACT = 'laszlo.zoltan@ttk.elte.hu';

// These are the software authors and release year, separate from the
// methodology paper. Preserve initials in all bibliographic formats.
const authors = [['Zoltán', 'L'], ['Batári', 'B'], ['Szarvas', 'G'], ['Korda', 'M']];
const title = 'Bark Microquadrat Analyzer';
const year = 2027;
const names = authors.map(([family, initial]) => family + ', ' + initial + '.');
const plain = authors.map(([family, initial]) => family + ' ' + initial);
const reference = plain.map(name => name + '.').join(', ') + ' (' + year + '): ' + title + ' ' + APP_VERSION + '.';
export const citation = { en: reference, hu: reference };

const chicago = [names[0], ...authors.slice(1).map(([family, initial]) => initial + '. ' + family)];
export const citationStyles = [
  ['AMA', plain.join(', ') + '. ' + title + '. Version ' + APP_VERSION + '. Computer software. ' + year + '.'],
  ['Chicago/Turabian', chicago.slice(0,-1).join(', ') + ', and ' + chicago.at(-1) + '. ' + year + '. ' +
    title + '. Version ' + APP_VERSION + '. Computer software.'],
  ['APA', names.slice(0,-1).join(', ') + ', & ' + names.at(-1) + ' (' + year + '). ' +
    title + ' (Version ' + APP_VERSION + ') [Computer software].'],
  ['MDPI / ACS', names.join('; ') + ' ' + title + ', Version ' + APP_VERSION + '; Computer Software, ' + year + '.'],
];

export const citationFiles = [
  ['BibTeX', 'bib', 'application/x-bibtex', [
    '@misc{Zoltan2027Bark,',
    '  author = {' + names.join(' and ') + '},',
    '  title = {{' + title + '}},',
    '  year = {' + year + '},',
    '  version = {' + APP_VERSION + '},',
    '  howpublished = {Computer software, version ' + APP_VERSION + '}',
    '}',
  ]],
  ['EndNote', 'enw', 'application/x-endnote-refer', [
    '%0 Computer Program', ...names.map(name => '%A ' + name), '%D ' + year,
    '%T ' + title, '%7 ' + APP_VERSION,
  ]],
  ['RIS', 'ris', 'application/x-research-info-systems', [
    'TY  - COMP', ...names.map(name => 'AU  - ' + name), 'PY  - ' + year,
    'TI  - ' + title, 'ET  - ' + APP_VERSION, 'ER  - ',
  ]],
];
