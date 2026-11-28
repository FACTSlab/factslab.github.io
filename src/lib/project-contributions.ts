import { labSite, projects, type Person, type Project } from './lab';
import { mapCatalogue } from './catalog-projections';

export interface ContributionLink {
  id: string;
  label: string;
  url: string;
  role?: string;
  year?: number;
  venue?: string;
  authors?: string[];
  projects: Project[];
  repository?: { label: string; url: string };
}

export interface ContributionLists {
  papers: ContributionLink[];
  datasets: ContributionLink[];
  software: ContributionLink[];
}

const records = await mapCatalogue({
  credits: 'contributors',
  connections: 'relations',
  identifiers: 'identifiers',
  resources: 'links',
  category: 'category',
  year: 'year',
  venue: 'venue',
  affiliation: 'currentAffiliation',
});
const byId = new Map(records.map(record => [record.id, record]));

const outputsByProject = new Map(projects.map(project => {
  const connections = byId.get('project:' + project.id)?.connections ?? [];
  const outputs = new Set<typeof records[number]>();
  for (const { type, target } of connections) {
    const output = byId.get(target);
    if (output && (type === 'hasProduct' || (type === 'relatedTo' && output.kind === 'software'))) outputs.add(output);
  }
  return [project.id, outputs] as const;
}));
const projectsByOutput = new Map<typeof records[number], Project[]>();
for (const project of projects) {
  for (const output of outputsByProject.get(project.id) ?? []) {
    const memberships = projectsByOutput.get(output) ?? [];
    memberships.push(project);
    projectsByOutput.set(output, memberships);
  }
}

export const affiliationFor = (person: Person) => byId.get('person:' + person.id)?.affiliation;

export function profileProjects(person: Person, lists: ContributionLists) {
  const connections = byId.get('person:' + person.id)?.connections ?? [];
  const projectsWithCredits = new Set(
    Object.values(lists).flatMap(links => links.flatMap(link => link.projects.map(project => project.id))),
  );
  const memberships = new Set(connections.filter(connection => connection.type === 'memberOf').map(connection => connection.target));
  return projects.filter(project => projectsWithCredits.has(project.id) || memberships.has('project:' + project.id));
}

export function contributionsFor(person: Person, project?: Project): ContributionLists {
  const lists: ContributionLists = { papers: [], datasets: [], software: [] };
  const recordId = 'person:' + person.id;
  for (const record of project ? outputsByProject.get(project.id) ?? [] : records) {
    const contributors = record.credits ?? [];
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
    const link = { id: record.id, label: record.title, url: path, role, projects: projectsByOutput.get(record) ?? [] };
    if (record.kind === 'paper') lists.papers.push({
      ...link, year: record.year, venue: record.venue, authors: contributors.map(credit => credit.name),
    });
    if (record.kind === 'dataset') lists.datasets.push(link);
    if (record.kind === 'software' && record.category !== 'Side project') {
      const repo = record.identifiers?.find(identifier => identifier.scheme === 'github');
      const source = record.resources?.find(resource => resource.label === 'Source code');
      if (repo && source) lists.software.push({ ...link, repository: { label: repo.value, url: source.url } });
    }
  }
  return lists;
}
