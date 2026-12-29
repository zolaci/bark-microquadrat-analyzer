// Treat filenames, comments and other imported session fields as text.
// The caller supplies plain strings, including for all translated labels.
export function statText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function statRow(title, detail) {
  return `<div><dt>${statText(title)}</dt><dd>${statText(detail)}</dd></div>`;
}
