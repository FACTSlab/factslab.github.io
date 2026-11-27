import type { CatalogRecord } from './catalog';

export const connectionKinds = [
  { id: 'paper', label: 'Papers' },
  { id: 'dataset', label: 'Datasets' },
  { id: 'lineage', label: 'Dataset lineage' },
  { id: 'software', label: 'Software' },
  { id: 'research', label: 'People and projects' },
] as const;

export const nodeLabels = {
  project: 'Project',
  person: 'Person',
  paper: 'Paper',
  dataset: 'Dataset',
  software: 'Software',
} as const;

export type ConnectionKind = typeof connectionKinds[number]['id'];
export type NodeKind = keyof typeof nodeLabels;
export type ConnectionNode = { id: string; title: string; kind: NodeKind; url: string; year?: number };
export type ConnectionEdge = { source: string; target: string; kind: ConnectionKind; reason: string; evidence?: string };
export type ConnectionGraph = { nodes: ConnectionNode[]; edges: ConnectionEdge[] };

export const connectionsPath = '/connections/';
export const connectionsUrl = (id: string) => connectionsPath + '?' + new URLSearchParams({ node: id });
export const otherEnd = (edge: ConnectionEdge, id: string) => edge.source === id ? edge.target : edge.source;

export function buildConnections(records: CatalogRecord[], site: string): ConnectionGraph {
  const localUrl = (url: string) => {
    const parsed = new URL(url, site);
    return parsed.origin === site ? parsed.pathname + parsed.search + parsed.hash : parsed.href;
  };
  const nodes = records.flatMap<ConnectionNode>(record => {
    const { id, title, kind, year } = record;
    if (kind === 'talk' || kind === 'explorer') return [];
    const url = localUrl(record.url);
    if (kind === 'software' && (record.category === 'Side project' || !url.startsWith('/code/') ||
      !record.identifiers?.some(identifier => identifier.scheme === 'github'))) return [];
    return [{ id, title, kind, url, year }];
  });
  const byNode = new Map(nodes.map(node => [node.id, node]));
  const byRecord = new Map(records.map(record => [record.id, record]));
  const datasets = records.filter(record => record.kind === 'dataset');
  const edges = new Map<string, ConnectionEdge>();

  function link(source: string, target: string, kind: ConnectionKind, reason: string, evidence?: string) {
    if (!byNode.has(source) || !byNode.has(target) || source === target) return;
    const pair = [source, target].sort().join('\0');
    if (!edges.has(pair)) edges.set(pair, { source, target, kind, reason, evidence });
  }

  for (const record of records) {
    const node = byNode.get(record.id);
    if (!node) continue;
    for (const relation of record.relations || []) {
      const target = byNode.get(relation.target);
      if (!target) continue;
      if (node.kind === 'person' && relation.type === 'memberOf' && target.kind === 'project') {
        link(node.id, target.id, 'research', 'Lab team membership');
      }
      if (node.kind === 'person' && relation.type === 'authored' && target.kind === 'paper') {
        link(node.id, target.id, 'paper', 'Authorship');
      }
      if (node.kind === 'project' && relation.type === 'hasMember' && target.kind === 'person') {
        link(node.id, target.id, 'research', 'Lab team membership');
      }
      if (node.kind === 'project' && relation.type === 'hasProduct') {
        if (target.kind === 'paper') link(node.id, target.id, 'paper', 'Project publication');
        if (target.kind === 'dataset') link(node.id, target.id, 'dataset', 'Project dataset');
        if (target.kind === 'software') link(node.id, target.id, 'software', 'Project software');
      }
      if (node.kind === 'project' && relation.type === 'relatedTo') {
        if (target.kind === 'project') link(node.id, target.id, 'research', 'Related research projects');
        if (target.kind === 'software') link(node.id, target.id, 'software', 'Software associated with this project');
      }
      if (node.kind === 'dataset' && relation.type === 'describedBy' && target.kind === 'paper') {
        link(node.id, target.id, 'dataset', 'Dataset described in this paper');
      }
      if (node.kind === 'dataset' && relation.type === 'sourceOf' && target.kind === 'dataset') {
        link(node.id, target.id, 'lineage', relation.description || target.title + ' builds on ' + node.title);
      }
      if (node.kind === 'software' && relation.type === 'relatedTo') {
        if (target.kind === 'paper') link(node.id, target.id, 'paper', 'Paper related to this software');
        if (target.kind === 'dataset') link(node.id, target.id, 'dataset', 'Dataset related to this software');
      }
    }
    if (node.kind === 'software') {
      for (const credit of record.contributors || []) {
        if (credit.record) link(credit.record, node.id, 'software', credit.role);
      }
    }
    if (node.kind === 'person') {
      const authored = new Set(record.relations?.filter(relation => relation.type === 'authored').map(relation => relation.target));
      for (const dataset of datasets) {
        const credit = dataset.contributors?.find(person => person.record === node.id);
        const paper = dataset.relations?.find(relation => relation.type === 'describedBy' && authored.has(relation.target));
        if (credit) link(node.id, dataset.id, 'dataset', credit.role, paper?.target);
        else if (paper && byRecord.get(paper.target)?.kind === 'paper') {
          link(node.id, dataset.id, 'dataset', 'Linked from a paper they authored', paper.target);
        }
      }
    }
  }
  return { nodes, edges: [...edges.values()] };
}
