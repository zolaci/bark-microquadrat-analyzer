// Documents and figures are bundled locally. Pass only formula blocks from
// these two trusted manuals to KaTeX, never user or archive content.
const figures = typeof document === 'undefined' ? {} : import.meta.glob('/docs/figures/*.{png,jpg}', {
  eager: true, query: '?url', import: 'default',
});

export function documentBlock(paragraph) {
  if (paragraph.startsWith('$$') && paragraph.endsWith('$$')) {
    const display = document.createElement('div');
    display.className = 'equation';
    const tex = paragraph.slice(2, -2).trim();
    display.textContent = tex;
    import('katex').then(({ default: katex }) => {
      katex.render(tex, display, { displayMode: true, output: 'mathml', trust: false });
    }).catch(() => { display.textContent = tex; });
    return display;
  }
  if (paragraph.startsWith('![')) {
    const group = document.createElement('div');
    // Keep the five workflow sketches compact and open each photograph
    // at its native resolution, independent of caption numbering or language.
    const entries = [...paragraph.matchAll(/!\[([^\]]+)\]\(\.\.\/figures\/([\w.-]+)\)/g)];
    group.className = entries.every(([, caption]) => /^4[/][ab] /.test(caption)) ? 'bark-key' : 'bark-figure';
    for (const [, caption, file] of entries) {
      const url = figures['/docs/figures/' + file];
      if (!url) continue;
      const figure = document.createElement('figure');
      const img = document.createElement('img');
      img.alt = caption;
      img.src = url;
      img.loading = 'lazy';
      const text = document.createElement('figcaption');
      text.textContent = caption;
      if (group.className === 'bark-figure') {
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.append(img);
        figure.append(link);
      } else figure.append(img);
      figure.append(text);
      group.append(figure);
    }
    return group;
  }
  const tag = paragraph.startsWith('### ') ? 'h4' : paragraph.startsWith('## ') ? 'h3' : 'p';
  const part = document.createElement(tag);
  for (const token of paragraph.replace(/^#{1,3} /, '').split(/(https:\/\/[^\s]+)/)) {
    if (!token.startsWith('https://')) part.append(token);
    else {
      const a = document.createElement('a');
      a.href = a.textContent = token;
      a.target = '_blank';
      a.rel = 'noopener';
      part.append(a);
    }
  }
  return part;
}
