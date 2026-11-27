import { connectionKinds, nodeLabels, otherEnd, type ConnectionEdge, type ConnectionGraph, type ConnectionNode } from './connections';
import { layoutConnections } from './connections-layout';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const recordActions = {
  person: 'Open lab profile',
  project: 'Open project',
  paper: 'Open paper',
  dataset: 'Open dataset record',
  software: 'Open software record',
};

export function bindConnections(explorer: HTMLElement) {
  const { nodes, edges }: ConnectionGraph = JSON.parse(explorer.querySelector('[data-graph]')!.textContent!);
  const byId = new Map(nodes.map(node => [node.id, node]));
  const adjacency = new Map(nodes.map(node => [node.id, [] as ConnectionEdge[]]));
  for (const edge of edges) {
    adjacency.get(edge.source)!.push(edge);
    adjacency.get(edge.target)!.push(edge);
  }
  const start = explorer.querySelector<HTMLSelectElement>('[data-start]')!;
  const filters = [...explorer.querySelectorAll<HTMLInputElement>('.connection-filters input')];
  const plot = explorer.querySelector<HTMLElement>('[data-plot]')!;
  const svg = plot.querySelector<SVGSVGElement>('[data-edges]')!;
  const marks = plot.querySelector<HTMLElement>('[data-marks]')!;
  const status = explorer.querySelector<HTMLElement>('[data-status]')!;
  const toggle = explorer.querySelector<HTMLButtonElement>('[data-toggle-list]')!;
  const list = explorer.querySelector<HTMLElement>('[data-list]')!;
  const details = explorer.querySelector<HTMLElement>('[data-inspect]')!;
  const fallback = start.value;
  let center = byId.get(fallback)!;
  let arrivedFrom: { node: ConnectionNode; edge: ConnectionEdge } | undefined;

  const enabled = () => new Set(filters.filter(filter => filter.checked).map(filter => filter.value));
  const matching = () => {
    const kinds = enabled();
    return adjacency.get(center.id)!.filter(edge => kinds.has(edge.kind))
      .map(edge => ({ edge, node: byId.get(otherEnd(edge, center.id))! }))
      .sort((a, b) => (b.node.year || 0) - (a.node.year || 0) || a.node.title.localeCompare(b.node.title));
  };

  function renderPlot(focusId?: string) {
    const { width, height } = plot.getBoundingClientRect();
    if (!width || !height) return;
    const focused = focusId || (document.activeElement instanceof HTMLElement ? document.activeElement.dataset.nodeId : undefined);
    const max = width < 500 ? 6 : width < 800 ? 8 : 10;
    const all = matching();
    const returning = all.find(item => item.node.id === arrivedFrom?.node.id);
    const queue = connectionKinds.map(kind => all.filter(item => item.edge.kind === kind.id && item !== returning));
    const shown = returning ? [returning.node] : [];
    for (let round = 0; round < max; round++) {
      for (const group of queue) {
        if (shown.length < max && group[round]) shown.push(group[round].node);
      }
    }
    const nodeIds = new Set([center.id, ...shown.map(node => node.id)]);
    const kinds = enabled();
    const visibleEdges = edges.filter(edge => kinds.has(edge.kind) && nodeIds.has(edge.source) && nodeIds.has(edge.target));
    const layout = layoutConnections(center, shown, visibleEdges, width, height);
    const positions = new Map(layout.nodes.map(node => [node.id, node]));
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.replaceChildren(...visibleEdges.map(edge => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      const source = positions.get(edge.source)!;
      const target = positions.get(edge.target)!;
      line.dataset.kind = edge.kind;
      line.toggleAttribute('data-context', edge.source !== center.id && edge.target !== center.id);
      line.setAttribute('x1', String(source.x));
      line.setAttribute('y1', String(source.y));
      line.setAttribute('x2', String(target.x));
      line.setAttribute('y2', String(target.y));
      return line;
    }));
    marks.style.setProperty('--node-width', layout.nodeWidth + 'px');
    marks.replaceChildren(...layout.nodes.map(node => {
      const button = element('button', 'network-node');
      button.type = 'button';
      button.dataset.nodeId = node.id;
      button.dataset.nodeKind = node.kind;
      button.toggleAttribute('data-center', node.id === center.id);
      button.title = node.title;
      button.style.left = node.x + 'px';
      button.style.top = node.y + 'px';
      button.setAttribute('aria-label', node.title + ', ' + nodeLabels[node.kind].toLowerCase() + (node.id === center.id ? ', centered' : ''));
      const mark = element('span', 'network-mark');
      mark.setAttribute('aria-hidden', 'true');
      button.append(mark, element('span', 'network-caption', node.title));
      button.addEventListener('click', event => {
        if (node.id === center.id) {
          details.querySelector('h2')?.focus({ preventScroll: true });
          details.scrollIntoView({ block: 'nearest' });
        } else choose(node.id, true, event.detail === 0);
      });
      return button;
    }));
    const focus = focused && [...marks.querySelectorAll('button')].find(button => button.dataset.nodeId === focused);
    if (focus) focus.focus({ preventScroll: true });
    status.textContent = all.length
      ? (shown.length < all.length ? 'Showing ' + shown.length + ' of ' : '') + all.length + (all.length === 1 ? ' connection' : ' connections')
      : adjacency.get(center.id)!.length ? 'Select a connection type to see nearby records.' : 'No connections are indexed for this record.';
    toggle.hidden = shown.length === all.length;
    if (toggle.hidden) setListExpanded(false);
  }

  function renderList() {
    const neighbors = matching();
    list.replaceChildren(...connectionKinds.flatMap(kind => {
      const items = neighbors.filter(item => item.edge.kind === kind.id);
      if (!items.length) return [];
      const group = element('section', 'network-list-group');
      group.append(element('h3', '', kind.label));
      const rows = element('ul');
      for (const { node, edge } of items) {
        const row = element('li');
        const button = element('button', '', node.title);
        button.type = 'button';
        button.addEventListener('click', () => {
          choose(node.id, true, true);
          plot.scrollIntoView({ block: 'nearest' });
        });
        row.append(button, element('small', '', edge.reason));
        rows.append(row);
      }
      group.append(rows);
      return [group];
    }));
  }

  function setListExpanded(expanded: boolean) {
    list.hidden = !expanded;
    toggle.textContent = expanded ? 'Hide connection list' : 'List all connections';
    toggle.setAttribute('aria-expanded', String(expanded));
    if (expanded) renderList();
  }

  function renderDetails() {
    const title = element('h2', '', center.title);
    title.id = 'connection-title';
    title.tabIndex = -1;
    const kind = element('p', 'detail-kind', nodeLabels[center.kind] + (center.year ? ' · ' + center.year : ''));
    const open = element('a', 'detail-open', center.url.startsWith('/') ? recordActions[center.kind] : 'Open external dataset');
    open.href = center.url;
    details.replaceChildren(kind, title, open);
    if (!arrivedFrom) return;
    const { node, edge } = arrivedFrom;
    const line = element('p', 'detail-route');
    const back = element('button', '', node.title);
    back.type = 'button';
    back.addEventListener('click', () => {
      choose(node.id, true, true);
      plot.scrollIntoView({ block: 'nearest' });
    });
    line.append(element('span', '', edge.reason.slice(0, 1).toUpperCase() + edge.reason.slice(1) + '. From '), back);
    const evidence = edge.evidence && byId.get(edge.evidence);
    if (evidence && evidence.id !== center.id) {
      const paper = element('a', 'detail-evidence', 'Related paper');
      paper.href = evidence.url;
      line.append(paper);
    }
    details.append(line);
  }

  function choose(id: string, updateUrl: boolean, focusCenter = false) {
    const next = byId.get(id) || byId.get(fallback)!;
    const previous = center;
    const edge = adjacency.get(previous.id)!.find(edge => otherEnd(edge, previous.id) === next.id);
    arrivedFrom = previous.id !== next.id && edge ? { node: previous, edge } : undefined;
    center = next;
    start.value = center.id;
    setListExpanded(false);
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set('node', center.id);
      if (url.href !== location.href) history.pushState(history.state, '', url);
    }
    renderDetails();
    renderPlot(focusCenter ? center.id : undefined);
  }

  const readUrl = () => new URLSearchParams(location.search).get('node') || fallback;
  const observer = new ResizeObserver(() => renderPlot());
  observer.observe(plot);
  window.addEventListener('popstate', () => choose(readUrl(), false));

  start.addEventListener('change', () => choose(start.value, true));
  for (const filter of filters) filter.addEventListener('change', () => {
    renderPlot();
    if (!list.hidden) renderList();
  });
  toggle.addEventListener('click', () => {
    setListExpanded(list.hidden);
    if (!list.hidden) list.scrollIntoView({ block: 'nearest' });
  });
  explorer.hidden = false;
  choose(readUrl(), false);
}
