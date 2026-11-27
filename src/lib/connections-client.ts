import {
  connectionKinds, type ConnectionEdge, type ConnectionGraph, type ConnectionKind,
  type ConnectionOutput, type ConnectionRoot,
} from './connections';

const pageSize = 3;
const kindLabels = { person: 'Lab member or alum', project: 'Research project', paper: 'Paper', dataset: 'Dataset', software: 'Software' };

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function recordLink(url: string, label: string) {
  const link = element('a', '', label);
  link.href = url;
  return link;
}

export function bindConnections(explorer: HTMLElement) {
  const { roots, outputs, edges }: ConnectionGraph = JSON.parse(explorer.querySelector('[data-graph]')!.textContent!);
  const byRoot = new Map(roots.map(root => [root.id, root]));
  const byOutput = new Map(outputs.map(output => [output.id, output]));
  const start = explorer.querySelector<HTMLSelectElement>('[data-start]')!;
  const filters = [...explorer.querySelectorAll<HTMLInputElement>('.connection-filters input')];
  const plot = explorer.querySelector<HTMLElement>('[data-plot]')!;
  const svg = plot.querySelector<SVGSVGElement>('[data-edges]')!;
  const center = plot.querySelector<HTMLButtonElement>('[data-root]')!;
  const centerTitle = center.querySelector<HTMLElement>('[data-root-title]')!;
  const groups = plot.querySelector<HTMLElement>('[data-groups]')!;
  const empty = plot.querySelector<HTMLElement>('[data-empty]')!;
  const status = explorer.querySelector<HTMLElement>('[data-status]')!;
  const details = explorer.querySelector<HTMLElement>('[data-inspect]')!;
  const fallback = start.value;
  const pages = new Map<ConnectionKind, number>();
  let root = byRoot.get(fallback)!;
  let selection: string | undefined;
  type Item = { output: ConnectionOutput; edge: ConnectionEdge };
  let neighbors: Item[] = [];

  function drawEdges() {
    const bounds = plot.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    svg.setAttribute('viewBox', '0 0 ' + bounds.width + ' ' + bounds.height);
    const origin = (mark: Element) => {
      const rect = mark.getBoundingClientRect();
      return { x: rect.left + rect.width / 2 - bounds.left, y: rect.top + rect.height / 2 - bounds.top };
    };
    const source = origin(center.querySelector('.node-mark')!);
    const paths: SVGPathElement[] = [];
    const addPath = (kind: string, d: string, active: boolean) => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.dataset.kind = kind;
      path.toggleAttribute('data-active', active);
      paths.push(path);
    };
    const narrow = getComputedStyle(center).flexDirection === 'row-reverse';
    const lanes = [...groups.querySelectorAll<HTMLElement>('.connection-group')];
    lanes.forEach((lane, index) => {
      const marks = [...lane.querySelectorAll<HTMLElement>('.graph-node')].map(button => ({
        ...origin(button.querySelector('.node-mark')!), active: button.dataset.output === selection,
      }));
      if (!marks.length) return;
      const first = marks[0];
      const rail = first.x - (narrow ? 19 + index * 5 : 16);
      const bend = source.y + (first.y - source.y) * (narrow ? .22 : .46);
      const kind = lane.dataset.kind!;
      addPath(kind, `M ${source.x} ${source.y} C ${source.x} ${bend} ${rail} ${bend} ${rail} ${first.y} V ${marks[marks.length - 1].y}`, marks.some(mark => mark.active));
      for (const mark of marks) addPath(kind, `M ${rail} ${mark.y} H ${mark.x}`, mark.active);
    });
    svg.replaceChildren(...paths);
  }

  function inspect(record?: ConnectionRoot | ConnectionOutput, edge?: ConnectionEdge) {
    selection = record?.id;
    center.setAttribute('aria-pressed', String(selection === root.id));
    for (const button of groups.querySelectorAll<HTMLButtonElement>('[data-output]')) {
      button.setAttribute('aria-pressed', String(button.dataset.output === selection));
    }
    details.replaceChildren();
    details.hidden = !record;
    if (record) {
      const type = element('p', 'detail-kind', kindLabels[record.kind] + ('year' in record && record.year ? ' · ' + record.year : ''));
      const title = element('h2', '', record.title);
      title.id = 'connection-title';
      title.tabIndex = -1;
      details.append(type, title);
      if (edge) details.append(element('p', 'detail-reason', edge.reason.slice(0, 1).toUpperCase() + edge.reason.slice(1) + '.'));
      const links = element('p', 'detail-links');
      const action = record.url.startsWith('/') ? {
        person: 'Open lab profile', project: 'Open project', paper: 'Open paper', dataset: 'Open dataset record', software: 'Open software record',
      }[record.kind] : 'Open external dataset';
      links.append(recordLink(record.url, action));
      const evidence = edge?.evidence && byOutput.get(edge.evidence);
      if (evidence) links.append(recordLink(evidence.url, 'Related paper'));
      details.append(links);

      const related = edges.filter(item => item.target === record.id && item.source !== root.id)
        .map(item => byRoot.get(item.source)!).sort((a, b) => a.title.localeCompare(b.title));
      if (related.length) {
        const next = element('div', 'detail-neighbors');
        next.append(element('span', '', 'Explore also'));
        for (const neighbor of related) {
          const button = element('button', '', neighbor.title);
          button.type = 'button';
          button.addEventListener('click', () => {
            chooseRoot(neighbor.id, true);
            start.focus({ preventScroll: true });
            explorer.scrollIntoView({ block: 'nearest' });
          });
          next.append(button);
        }
        details.append(next);
      }
    }
    drawEdges();
  }

  function reveal(event: MouseEvent, record: ConnectionRoot | ConnectionOutput, edge?: ConnectionEdge) {
    inspect(record, edge);
    if (event.detail === 0) details.querySelector('h2')?.focus({ preventScroll: true });
    details.scrollIntoView({ block: 'nearest' });
  }

  function renderPlot() {
    const visible = connectionKinds.flatMap(kind => {
      if (!filters.some(filter => filter.value === kind.id && filter.checked)) return [];
      const items = neighbors.filter(item => item.output.kind === kind.id);
      return items.length ? [{ ...kind, items }] : [];
    });
    groups.style.setProperty('--groups', String(Math.max(1, visible.length)));
    groups.replaceChildren(...visible.map(({ id, label, items }) => {
      const lane = element('div', 'connection-group');
      lane.dataset.kind = id;
      lane.setAttribute('role', 'group');
      lane.setAttribute('aria-label', label);
      const index = pages.get(id) || 0;
      const first = index * pageSize;
      const nodes = element('div', 'connection-nodes');
      for (const { output, edge } of items.slice(first, first + pageSize)) {
        const button = element('button', 'graph-node');
        button.type = 'button';
        button.dataset.output = output.id;
        button.title = output.title;
        button.setAttribute('aria-pressed', String(selection === output.id));
        button.setAttribute('aria-controls', 'connection-details');
        const mark = element('span', 'node-mark');
        mark.setAttribute('aria-hidden', 'true');
        button.append(mark, element('span', 'node-title', output.title));
        button.addEventListener('click', event => reveal(event, output, edge));
        nodes.append(button);
      }
      lane.append(nodes);
      if (items.length > pageSize) {
        const paging = element('div', 'connection-pagination');
        const previous = element('button', '', '‹');
        const next = element('button', '', '›');
        for (const [button, direction, caption] of [[previous, -1, 'Previous'], [next, 1, 'Next']] as const) {
          button.type = 'button';
          button.dataset.direction = String(direction);
          button.setAttribute('aria-label', caption + ' ' + label.toLowerCase());
          button.disabled = direction < 0 ? first === 0 : first + pageSize >= items.length;
          button.addEventListener('click', () => {
            pages.set(id, index + direction);
            inspect();
            renderPlot();
            const current = groups.querySelector(`[data-kind="${id}"]`)!;
            const preferred = current.querySelector<HTMLButtonElement>(`[data-direction="${direction}"]:enabled`);
            (preferred || current.querySelector<HTMLButtonElement>('[data-direction]:enabled'))?.focus({ preventScroll: true });
          });
        }
        paging.append(previous, element('span', '', (first + 1) + '–' + Math.min(first + pageSize, items.length) + ' of ' + items.length), next);
        lane.append(paging);
      }
      return lane;
    }));
    empty.hidden = visible.length > 0;
    empty.textContent = neighbors.length ? 'Select a connection type to show its records.' : 'There are no indexed papers, datasets, or software for this selection.';
    status.textContent = visible.map(kind => kind.items.length + ' ' + (
      kind.id === 'software' ? 'software ' + (kind.items.length === 1 ? 'record' : 'records')
        : kind.items.length === 1 ? kind.id : kind.label.toLowerCase()
    )).join(', ');
    drawEdges();
  }

  function chooseRoot(id: string, updateUrl: boolean) {
    root = byRoot.get(id) || byRoot.get(fallback)!;
    start.value = root.id;
    centerTitle.textContent = root.title;
    center.dataset.rootKind = root.kind;
    center.setAttribute('aria-label', root.title + ', ' + kindLabels[root.kind]);
    center.setAttribute('aria-controls', 'connection-details');
    pages.clear();
    neighbors = edges.filter(edge => edge.source === root.id)
      .map(edge => ({ edge, output: byOutput.get(edge.target)! }))
      .sort((a, b) => (b.output.year || 0) - (a.output.year || 0) || a.output.title.localeCompare(b.output.title));
    if (updateUrl) {
      const url = new URL(window.location.href);
      if (url.searchParams.get('node') !== root.id) {
        url.searchParams.set('node', root.id);
        window.history.pushState(window.history.state, '', url);
      }
    }
    inspect();
    renderPlot();
  }

  const readUrl = () => new URLSearchParams(location.search).get('node') || fallback;
  const listeners = new AbortController();
  const observer = new ResizeObserver(drawEdges);
  observer.observe(plot);
  window.addEventListener('popstate', () => {
    if (explorer.isConnected) chooseRoot(readUrl(), false);
  }, { signal: listeners.signal });
  document.addEventListener('astro:before-swap', () => {
    observer.disconnect();
    listeners.abort();
  }, { once: true });

  center.addEventListener('click', event => reveal(event, root));
  start.addEventListener('change', () => chooseRoot(start.value, true));
  for (const filter of filters) filter.addEventListener('change', () => {
    inspect();
    renderPlot();
  });
  explorer.dataset.bound = 'true';
  explorer.hidden = false;
  chooseRoot(readUrl(), false);
}
