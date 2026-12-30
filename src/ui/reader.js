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
      img.alt = caption.replaceAll('*', '');
      img.src = url;
      img.loading = 'lazy';
      const text = document.createElement('figcaption');
      appendInline(text, caption);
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
  const tag = paragraph.startsWith('### ') ? 'h4' : paragraph.startsWith('## ') ? 'h3' : paragraph.startsWith('# ') ? 'span' : 'p';
  const part = document.createElement(tag);
  appendInline(part, paragraph.replace(/^#{1,3} /, ''));
  return part;
}

// Render the small inline subset used by the bundled guides as DOM nodes.
function appendInline(parent, text) {
  for (const token of text.split(/(https:\/\/[^\s]+|\*[^*\n]+\*)/)) {
    if (token.startsWith('https://')) {
      const link = document.createElement('a');
      link.href = link.textContent = token;
      link.target = '_blank';
      link.rel = 'noopener';
      parent.append(link);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      const emphasis = document.createElement('em');
      emphasis.textContent = token.slice(1,-1);
      parent.append(emphasis);
    } else parent.append(token);
  }
}

// Windows checkouts may use CRLF. A stray carriage return after the
// closing $$ would otherwise turn the display equation into plain text.
export function documentParagraphs(text) {
  return text.replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/);
}

export function renderChapters(body, text, contents) {
  const navigation = document.createElement('select');
  navigation.setAttribute('aria-label', contents);
  navigation.add(new Option(contents, ''));
  const chapters = [];
  let section = body;
  for (const paragraph of documentParagraphs(text)) {
    const part = documentBlock(paragraph);
    if (/^#{1,2} /.test(paragraph)) {
      section = document.createElement('details');
      const heading = document.createElement('summary');
      heading.append(part);
      section.append(heading);
      body.append(section);
      if (paragraph.startsWith('## ')) {
        const id = String(chapters.length);
        const chapter = section;
        chapters.push(chapter);
        navigation.add(new Option(part.textContent, id));
        chapter.ontoggle = () => {
          if (chapter.open) navigation.value = id;
          else if (navigation.value === id) navigation.value = '';
        };
      }
    } else section.append(part);
  }
  navigation.onchange = () => {
    if (navigation.value === '') body.scrollTop = 0;
    else {
      const chapter = chapters[navigation.value];
      chapter.open = true;
      chapter.scrollIntoView({block:'start'});
    }
  };
  body.tabIndex = 0;
  body.parentElement.classList.add('reader');
  body.before(navigation);
}
