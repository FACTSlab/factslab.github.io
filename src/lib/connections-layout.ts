import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force';
import type { ConnectionEdge, ConnectionNode } from './connections';

export type Point = { x: number; y: number };
type LayoutNode = ConnectionNode & Point & { targetX: number; targetY: number; fx?: number; fy?: number };
type PreviousLayout = { centerId: string; positions: ReadonlyMap<string, Point> };

export function layoutConnections(
  center: ConnectionNode, neighbors: ConnectionNode[], edges: ConnectionEdge[], width: number, height: number,
  previous?: PreviousLayout,
) {
  const nodeWidth = width < 390 ? 92 : width < 550 ? 110 : 132;
  const centerX = width / 2;
  const centerY = (height - 34) / 2;
  const radiusX = Math.min(centerX - nodeWidth / 2 - 9, width * .37);
  const radiusY = (height - 118) / 2;
  const onRing = (angle: number) => ({ x: centerX + Math.cos(angle) * radiusX, y: centerY + Math.sin(angle) * radiusY });
  const leaves: LayoutNode[] = neighbors.map((node, index) => {
    const { x: targetX, y: targetY } = onRing(-Math.PI / 2 + 2 * Math.PI * index / neighbors.length);
    return { ...node, x: targetX, y: targetY, targetX, targetY };
  });
  const nodes: LayoutNode[] = [{ ...center, x: centerX, y: centerY, fx: centerX, fy: centerY, targetX: centerX, targetY: centerY }, ...leaves];
  const left = nodeWidth / 2 + 7;
  const right = width - left;
  const bottom = height - 66;
  const simulation = forceSimulation<LayoutNode>(nodes)
    .force('links', forceLink(edges.map(edge => ({ ...edge }))).id((node: LayoutNode) => node.id)
      .distance(width < 500 ? 105 : 162).strength(.036))
    .force('charge', forceManyBody().strength(width < 500 ? -48 : -105))
    .force('collision', forceCollide(width < 500 ? 35 : 47).iterations(3))
    .force('x', forceX<LayoutNode>(node => node.targetX).strength(.65))
    .force('y', forceY<LayoutNode>(node => node.targetY).strength(.65))
    .stop();

  for (let tick = 0; tick < 120; tick++) {
    simulation.tick();
    for (const node of leaves) {
      node.x = Math.max(left, Math.min(right, node.x));
      node.y = Math.max(20, Math.min(bottom, node.y));
    }
  }
  if (previous) {
    // Keep shared nodes as anchors. Reuse the selected node's former spot for the old center when it fits.
    const occupied: Point[] = [nodes[0]];
    const unplaced: LayoutNode[] = [];
    const clearance = (point: Point) => Math.min(...occupied.map(other => Math.max(
      Math.abs(point.x - other.x) / (nodeWidth - 5), Math.abs(point.y - other.y) / 66,
    )));
    const place = (node: LayoutNode, point: Point) => {
      Object.assign(node, { x: point.x, y: point.y });
      occupied.push(node);
    };
    for (const node of leaves) {
      const point = node.id === previous.centerId ? undefined : previous.positions.get(node.id);
      if (point && clearance(point) >= 1) place(node, point);
      else unplaced.push(node);
    }
    const ring = Array.from({ length: 32 }, (_, i) => onRing(2 * Math.PI * i / 32));
    const grid = Array.from({ length: 9 }, (_, row) => Array.from({ length: 9 }, (_, col) => ({
      x: left + col * (right - left) / 8,
      y: 20 + row * (bottom - 20) / 8,
    }))).flat();
    for (const node of unplaced) {
      const preferred = previous.positions.get(node.id === previous.centerId ? center.id : node.id) || node;
      const candidates = [preferred, ...ring, ...grid].map(point => ({
        point,
        room: Math.min(1, clearance(point)),
        distance: Math.hypot((point.x - preferred.x) / nodeWidth, (point.y - preferred.y) / 66),
      }));
      candidates.sort((a, b) => b.room - a.room || a.distance - b.distance);
      place(node, candidates[0].point);
    }
  }
  return { nodes, nodeWidth };
}
