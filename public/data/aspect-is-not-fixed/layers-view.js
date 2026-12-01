const LAYERS_PDS = 'https://repo.layers.pub';
const label = new Intl.NumberFormat('en', { maximumFractionDigits: 3 });

function element(tag, text, attributes = {}) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
  return item;
}

function recordLink(uri, text) {
  const [repo, collection, rkey] = uri.slice(5).split('/');
  const url = new URL('/xrpc/com.atproto.repo.getRecord', LAYERS_PDS);
  url.search = new URLSearchParams({ repo, collection, rkey }).toString();
  return element('a', text, { href: url.href });
}

let index;
let filters = { term: '', generality: '' };

export async function renderLayers(container) {
  const main = element('section', '', { class: 'layers-records' });
  main.append(element('h2', 'Layers records'));
  const status = element('p', 'Loading released stimulus records…', { role: 'status' });
  main.append(status);
  container.replaceChildren(main);
  try {
    index ??= fetch(new URL('layers.json', import.meta.url)).then(async response => {
      if (!response.ok) throw new Error(String(response.status));
      const catalog = await response.json();
      if (catalog.version !== 1 || !Array.isArray(catalog.rows)) throw new Error('Unknown projection format');
      return catalog.rows;
    });
    const rows = await index;
    if (!main.isConnected) return;
    const form = element('form', '', { class: 'layers-filters', role: 'search' });
    const input = element('input', '', { type: 'search', placeholder: 'Verb, stimulus, or roleset', 'aria-label': 'Filter stimuli' });
    input.value = filters.term;
    const group = element('select', '', { 'aria-label': 'Generality' });
    for (const value of ['', 'contentful', 'bleached', 'templatic']) {
      group.append(element('option', value || 'All generalities', { value }));
    }
    group.value = filters.generality;
    form.append(input, group);
    form.addEventListener('submit', event => event.preventDefault());
    main.insertBefore(form, status);
    const list = element('ul', '', { class: 'layer-list' });
    const more = element('button', 'Show more', { class: 'button', type: 'button' });
    main.append(list, more);
    let limit = 24;
    const measureNames = { 'cloze-logit': 'Cloze', 'overlap-in-logit': 'Overlap under in', 'overlap-for-logit': 'Overlap under for' };
    function update() {
      filters = { term: input.value, generality: group.value };
      const terms = filters.term.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const matching = rows.filter(row => {
        const search = [row.text, row.verb, row.roleset].join(' ').toLowerCase();
        return (!filters.generality || row.generality === filters.generality) && terms.every(term => search.includes(term));
      });
      status.textContent = matching.length ? `${matching.length} of ${rows.length} stimuli` : 'No stimuli match these filters.';
      list.replaceChildren(...matching.slice(0, limit).map(row => {
        const item = element('li');
        item.append(element('strong', row.text), element('p', [row.verb, row.generality, row.roleset, row.concreteness].filter(Boolean).join(' / '), { class: 'quiet' }));
        const details = element('details');
        details.append(element('summary', 'Measures and provenance'));
        const data = element('dl');
        for (const [name, value] of Object.entries(row.measures)) {
          data.append(element('dt', measureNames[name] + ' (logit)'), element('dd', label.format(value)));
        }
        if (row.unit) data.append(element('dt', 'Evaluation time unit'), element('dd', row.unit));
        details.append(data);
        const links = element('p', '', { class: 'links' });
        links.append(recordLink(row.uri, 'AT Protocol expression'), recordLink(row.annotationUri, 'Layers annotation'));
        details.append(links);
        item.append(details);
        return item;
      }));
      more.hidden = limit >= matching.length;
    }
    form.addEventListener('input', () => { limit = 24; update(); });
    more.addEventListener('click', () => { limit += 24; update(); });
    update();
  } catch {
    index = undefined;
    status.textContent = 'The Layers record index could not be loaded.';
    const retry = element('button', 'Try again', { type: 'button', class: 'button' });
    retry.onclick = () => renderLayers(container);
    main.append(retry);
  }
}
