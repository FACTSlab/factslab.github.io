import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force';
import type { ConnectionEdge, ConnectionNode } from './connections';

type LayoutNode = ConnectionNode & { x: number; y: number; targetX: number; targetY: number; fx?: number; fy?: number };

export function layoutConnections(
  center: ConnectionNode, neighbors: ConnectionNode[], edges: ConnectionEdge[], width: number, height: number,
) {
  const nodeWidth = width < 390 ? 92 : width < 550 ? 110 : 132;
  const centerX = width / 2;
  const centerY = (height - 34) / 2;
  const radiusX = Math.min(centerX - nodeWidth / 2 - 9, width * .37);
  const radiusY = (height - 118) / 2;
  const leaves: LayoutNode[] = neighbors.map((node, index) => {
    const angle = -Math.PI / 2 + 2 * Math.PI * index / neighbors.length;
    const targetX = centerX + Math.cos(angle) * radiusX;
    const targetY = centerY + Math.sin(angle) * radiusY;
    return { ...node, x: targetX, y: targetY, targetX, targetY };
  });
  const nodes: LayoutNode[] = [{ ...center, x: centerX, y: centerY, fx: centerX, fy: centerY, targetX: centerX, targetY: centerY }, ...leaves];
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
      node.x = Math.max(nodeWidth / 2 + 7, Math.min(width - nodeWidth / 2 - 7, node.x));
      node.y = Math.max(20, Math.min(height - 66, node.y));
    }
  }
  return { nodes, nodeWidth };
}
