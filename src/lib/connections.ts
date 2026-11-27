import type { CatalogRecord } from './catalog';

export const connectionKinds = [
  { id: 'paper', label: 'Papers' },
  { id: 'dataset', label: 'Datasets' },
  { id: 'software', label: 'Software' },
] as const;

export type ConnectionKind = typeof connectionKinds[number]['id'];
export type ConnectionRoot = { id: string; title: string; kind: 'person' | 'project'; url: string };
export type ConnectionOutput = { id: string; title: string; kind: ConnectionKind; url: string; year?: number };
export type ConnectionEdge = { source: string; target: string; reason: string; evidence?: string };
export type ConnectionGraph = { roots: ConnectionRoot[]; outputs: ConnectionOutput[]; edges: ConnectionEdge[] };

export const connectionsUrl = (id: string) => '/code/connections/?' + new URLSearchParams({ node: id });

export function buildConnections(records: CatalogRecord[], site: string): ConnectionGraph {
  const localUrl = (url: string) => {
    const parsed = new URL(url, site);
    return parsed.origin === site ? parsed.pathname + parsed.search + parsed.hash : parsed.href;
  };
  const roots = records.flatMap<ConnectionRoot>(record => record.kind === 'person' || record.kind === 'project'
    ? [{ id: record.id, title: record.title, kind: record.kind, url: localUrl(record.url) }] : []);
  const outputs = records.flatMap<ConnectionOutput>(record => {
    if (record.kind !== 'paper' && record.kind !== 'dataset'
      && !(record.kind === 'software' && record.identifiers?.some(identifier => identifier.scheme === 'github') && localUrl(record.url).startsWith('/code/'))) return [];
    return [{ id: record.id, title: record.title, kind: record.kind, url: localUrl(record.url), year: record.year }];
  });
  const outputById = new Map(outputs.map(output => [output.id, output]));
  const recordById = new Map(records.map(record => [record.id, record]));
  const datasets = records.filter(record => record.kind === 'dataset');
  const edges = roots.flatMap(root => {
    const neighbors = new Map<string, ConnectionEdge>();
    const link = (target: string, reason: string, evidence?: string) => {
      if (!neighbors.has(target) && outputById.has(target)) neighbors.set(target, { source: root.id, target, reason, evidence });
    };
    for (const relation of recordById.get(root.id)?.relations || []) {
      const target = outputById.get(relation.target);
      if (!target) continue;
      if (root.kind === 'project') {
        if (relation.type === 'hasProduct') {
          const reason = target.kind === 'paper' ? 'Project publication' : target.kind === 'dataset' ? 'Project dataset' : 'Project software';
          link(target.id, reason);
        } else if (relation.type === 'relatedTo' && target.kind === 'software') {
          link(target.id, 'Software associated with this project');
        }
      } else if (relation.type === 'authored' && target.kind === 'paper') {
        link(target.id, 'Author on this paper');
      } else if (relation.type === 'relatedTo' && target.kind === 'software') {
        const credit = recordById.get(target.id)?.contributors?.find(person => person.record === root.id);
        if (credit) link(target.id, credit.role);
      }
    }
    if (root.kind === 'person') {
      for (const dataset of datasets) {
        const credit = dataset.contributors?.find(person => person.record === root.id);
        const paper = dataset.relations?.find(relation => relation.type === 'describedBy' && neighbors.has(relation.target));
        if (credit) link(dataset.id, credit.role, paper?.target);
        else if (paper) link(dataset.id, 'Linked from a paper they authored', paper.target);
      }
    }
    return [...neighbors.values()];
  });
  const connected = new Set(edges.map(edge => edge.target));
  return { roots, edges, outputs: outputs.filter(output => connected.has(output.id)) };
}
