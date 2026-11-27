import type { CatalogRecord } from './catalog';
import { labSite, type Person, type Project } from './lab';
import { projectCatalogue } from './catalog-projections';

export interface ContributionLink {
  id: string;
  label: string;
  url: string;
  role?: string;
  year?: number;
}

export interface ContributionLists {
  papers: ContributionLink[];
  datasets: ContributionLink[];
  software: ContributionLink[];
}

const records = await projectCatalogue(['contributors', 'relations', 'identifiers', 'links', 'category', 'year']);
const byId = new Map(records.map(record => [record.id, record]));

function projectRecords(project: Project): CatalogRecord[] {
  const relations = byId.get('project:' + project.id)?.relations ?? [];
  const outputs = new Set<CatalogRecord>();
  for (const { type, target } of relations) {
    const record = byId.get(target);
    if (record && (type === 'hasProduct' || (type === 'relatedTo' && record.kind === 'software'))) outputs.add(record);
  }
  return [...outputs];
}

export function contributionsFor(person: Person, project?: Project): ContributionLists {
  const lists: ContributionLists = { papers: [], datasets: [], software: [] };
  const recordId = 'person:' + person.id;
  for (const record of project ? projectRecords(project) : records) {
    const contributors = record.contributors ?? [];
    const matched = contributors.filter(credit => credit.record === recordId);
    if (!matched.length) continue;
    const roles = new Set(matched.map(credit => {
      if (credit.role !== 'author') return credit.role?.trim();
      if (record.kind === 'dataset') return 'Dataset author';
      return contributors.length === 1 ? 'Author' : 'Coauthor';
    }).filter(Boolean));
    const role = [...roles].join(', ');
    const url = new URL(record.url);
    const path = url.origin === labSite ? url.pathname + url.search + url.hash : url.href;
    const link = { id: record.id, label: record.title, url: path, role };
    if (record.kind === 'paper') lists.papers.push({ ...link, year: record.year });
    if (record.kind === 'dataset') lists.datasets.push(link);
    if (record.kind === 'software' && record.category !== 'Side project') {
      const repo = record.identifiers?.find(identifier => identifier.scheme === 'github');
      const source = record.links?.find(link => link.label === 'Source code');
      if (repo && source) lists.software.push({ ...link, label: repo.value, url: source.url });
    }
  }
  return lists;
}
