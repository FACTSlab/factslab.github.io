import { nodeLabels, type ConnectionEdge, type ConnectionNode } from './connections';
import type { Point } from './connections-layout';
import { createConnectionTooltip } from './connections-tooltip';

type PlotNode = ConnectionNode & Point;
type NodeMark = { button: HTMLButtonElement; description: HTMLSpanElement; point: Point; opacity: number };
type EdgeMark = { path: SVGPathElement; opacity: number };

const duration = 340;
const interpolate = (from: number, to: number, t: number) => from + (to - from) * t;

function edgePath(edge: ConnectionEdge, source: Point, target: Point) {
  const from = `M${source.x},${source.y}`;
  const end = `${target.x},${target.y}`;
  if (edge.kind !== 'lineage') return from + ' L' + end;

  // Leave space around the arrow where another record can sit on the straight route.
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const bend = Math.min(.2, 36 / Math.max(1, Math.hypot(dx, dy)));
  const point = (fraction: number) =>
    `${source.x + dx * fraction - dy * bend},${source.y + dy * fraction + dx * bend}`;
  return `${from} Q${point(.25)} ${point(.5)} Q${point(.75)} ${end}`;
}

export function createConnectionPlot(
  plot: HTMLElement, svg: SVGSVGElement, marks: HTMLElement, select: (id: string, keyboard: boolean) => void,
) {
  const nodeMarks = new Map<string, NodeMark>();
  const edgeMarks = new Map<ConnectionEdge, EdgeMark>();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const tooltip = createConnectionTooltip(plot);
  let frame = 0;
  let centerId: string | undefined;

  function addNode(node: PlotNode) {
    const button = document.createElement('button');
    button.className = 'network-node';
    button.type = 'button';
    button.dataset.nodeId = node.id;
    button.dataset.nodeKind = node.kind;
    const mark = document.createElement('span');
    mark.className = 'network-mark';
    mark.setAttribute('aria-hidden', 'true');
    const caption = document.createElement('span');
    caption.className = 'network-caption';
    caption.textContent = node.title;
    const description = document.createElement('span');
    description.hidden = true;
    description.id = 'connection-description-' + node.id;
    button.setAttribute('aria-describedby', description.id);
    button.append(mark, caption, description);
    tooltip.watch(button);
    button.addEventListener('click', event => {
      const keyboard = event.detail === 0;
      if (!keyboard) tooltip.dismiss();
      select(node.id, keyboard);
    });
    marks.append(button);
    const visual = { button, description, point: { x: node.x, y: node.y }, opacity: 0 };
    nodeMarks.set(node.id, visual);
    return visual;
  }

  function addEdge(edge: ConnectionEdge) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.classList.add('connection-edge');
    path.dataset.kind = edge.kind;
    if (edge.kind === 'lineage') path.setAttribute('marker-mid', 'url(#dataset-lineage-arrow)');
    svg.append(path);
    const visual = { path, opacity: 0 };
    edgeMarks.set(edge, visual);
    return visual;
  }

  function render(
    nodes: PlotNode[], edges: ConnectionEdge[], width: number, height: number, nodeWidth: number, animate: boolean,
  ) {
    cancelAnimationFrame(frame);
    const previousCenter = centerId;
    centerId = nodes[0].id;
    const destinations = new Map(nodes.map(node => [node.id, node]));
    const visibleEdges = new Set(edges);
    const reasons = new Map<string, string>();
    for (const edge of edges) {
      if (edge.source === centerId) reasons.set(edge.target, edge.reason);
      if (edge.target === centerId) reasons.set(edge.source, edge.reason);
    }
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    marks.style.setProperty('--node-width', nodeWidth + 'px');
    for (const node of nodes) {
      const { button, description } = nodeMarks.get(node.id) || addNode(node);
      const selected = node.id === centerId;
      button.toggleAttribute('data-center', selected);
      button.setAttribute('aria-label', node.title + ', ' + nodeLabels[node.kind].toLowerCase() + (selected ? ', centered' : ''));
      const reason = reasons.get(node.id) || '';
      description.textContent = selected ? 'Current center' : reason.charAt(0).toUpperCase() + reason.slice(1);
    }
    for (const edge of edges) {
      const { path } = edgeMarks.get(edge) || addEdge(edge);
      path.toggleAttribute('data-context', edge.source !== centerId && edge.target !== centerId);
    }

    const moves = [...nodeMarks].map(([id, visual]) => {
      const destination = destinations.get(id);
      visual.button.inert = !destination;
      if (!destination) visual.button.removeAttribute('data-center');
      const from = visual.point;
      const to = destination || from;
      return { id, visual, from, to, opacity: visual.opacity, endOpacity: destination ? 1 : 0 };
    });
    const lines = [...edgeMarks].map(([edge, visual]) => {
      const contextOpacity = edge.kind === 'lineage' ? .72 : .37;
      const opacity = visual.path.hasAttribute('data-context') ? contextOpacity : 1;
      return { edge, visual, opacity: visual.opacity, endOpacity: visibleEdges.has(edge) ? opacity : 0 };
    });

    // Give the two markers separate paths when the old center moves into the selected node's former spot.
    const outgoingCenter = moves.find(move => move.id === previousCenter && move.endOpacity);
    const incomingCenter = moves.find(move => move.id === centerId)!;
    let bend = { x: 0, y: 0 };
    if (previousCenter !== centerId && outgoingCenter && Math.hypot(
      outgoingCenter.to.x - incomingCenter.from.x, outgoingCenter.to.y - incomingCenter.from.y,
    ) < 28) {
      const dx = outgoingCenter.to.x - outgoingCenter.from.x;
      const dy = outgoingCenter.to.y - outgoingCenter.from.y;
      const scale = Math.min(.31, 54 / Math.max(1, Math.hypot(dx, dy)));
      bend = { x: -dy * scale, y: dx * scale };
    }

    function paint(progress: number) {
      const t = progress * progress * (3 - 2 * progress);
      const arc = 4 * t * (1 - t);
      for (const move of moves) {
        const { id, visual, from, to, opacity, endOpacity } = move;
        let x = interpolate(from.x, to.x, t);
        let y = interpolate(from.y, to.y, t);
        if (move === outgoingCenter && arc) {
          x = Math.max(nodeWidth / 2 + 7, Math.min(width - nodeWidth / 2 - 7, x + bend.x * arc));
          y = Math.max(20, Math.min(height - 66, y + bend.y * arc));
        }
        visual.point = { x, y };
        visual.opacity = interpolate(opacity, endOpacity, t);
        visual.button.style.left = x + 'px';
        visual.button.style.top = y + 'px';
        visual.button.style.opacity = String(visual.opacity);
        if (progress === 1 && !endOpacity) {
          visual.button.remove();
          nodeMarks.delete(id);
        }
      }
      for (const { edge, visual, opacity, endOpacity } of lines) {
        if (progress === 1 && !endOpacity) {
          visual.path.remove();
          edgeMarks.delete(edge);
          continue;
        }
        const { point: source } = nodeMarks.get(edge.source)!;
        const { point: target } = nodeMarks.get(edge.target)!;
        visual.opacity = interpolate(opacity, endOpacity, t);
        visual.path.setAttribute('d', edgePath(edge, source, target));
        visual.path.style.opacity = String(visual.opacity);
      }
      tooltip.update();
    }

    const animated = animate && !reducedMotion.matches;
    marks.toggleAttribute('data-animating', animated);
    paint(animated ? 0 : 1);
    if (animated) {
      const started = performance.now();
      const step = (now: number) => {
        const progress = reducedMotion.matches ? 1 : Math.max(0, Math.min(1, (now - started) / duration));
        paint(progress);
        if (progress < 1) frame = requestAnimationFrame(step);
        else marks.removeAttribute('data-animating');
      };
      frame = requestAnimationFrame(step);
    }
  }

  return { render, buttonFor: (id: string) => nodeMarks.get(id)?.button };
}
