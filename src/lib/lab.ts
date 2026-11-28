import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { load } from 'js-yaml';
import { entries } from 'bibtex-parse';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { webUrl, type CatalogRecord, type CurrentAffiliation, type LabMembership, type RecordLink } from './catalog';
import { fundingFor } from './funding';
import { aspect, multivent } from './research-stack';
import { connectionsPath } from './connections';
import { softwareTools, type SoftwareTool } from './software';
import { chiveMetadata, paperMetadata } from './paper-metadata';
import aspectRecords from '../data/aspect-record-content.json';
import type { SearchItem } from './site-search';

export const labSite = 'https://factslab.io';
export const membershipLabels = { primary: 'Primary member', affiliate: 'Affiliate member' } satisfies Record<LabMembership, string>;
type ProfileData = { name?: string; description?: string; image?: string; imageSource?: string; website?: string; websiteLabel?: string; projects?: string[]; papers?: string[]; topics?: string[] };
type ProfilePage = { person_id: string; title: string; category: string; membership?: LabMembership; published?: boolean; order?: number; position?: string; description?: string; image?: string; website?: string };
type ProjectPage = {
  topics?: string[]; project_id: string; title: string;
  published?: boolean; description?: string; text?: string; website?: string;
  collaborators?: RecordLink[]; related_projects?: string[]; explorer?: RecordLink;
};
type LegacyPaper = { bib_key: string; citation: string; chive_uri?: string; links?: { label: string; href: string; save?: string }[] };
type LegacyResearch = Record<string, { papers?: string[] } | null>;
type BibFields = { key: string; type?: string; [field: string]: string | undefined };
const root = process.cwd();
const yaml = <T>(filename: string) => load(readFileSync(join(root, filename), 'utf8')) as T;
const data = yaml<{ people: Record<string, ProfileData> }>('_data/people.yml').people;
const alumni = yaml<Record<string, CurrentAffiliation>>('_data/alumni-affiliations.yml');
const associations = yaml<LegacyResearch>('_data/research.yml');
const nav = yaml<{ nav: { children?: { page_id: string }[] }[] }>('_data/navigation.yml');
const order = nav.nav.flatMap(entry => (entry.children || []).map(child => child.page_id.toLowerCase()));
const publicFile = (path: string | undefined) => path && existsSync(join(root, 'public', path)) ? path : undefined;

const htmlEntities: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const plain = (text: string) => text.replace(/<[^>]*>/g, '').replace(/&(nbsp|amp|lt|gt|quot|apos);/g, (_, name: string) => htmlEntities[name]).trim();
const bibText = (value: string | undefined) => value?.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
const absolute = (path: string) => new URL(path, labSite).href;

const seniorityByCategory = new Map([
  ['Faculty', 1],
  ['Postdoc', 2],
  ['PhD', 3],
  ['MA', 4], ['MS', 4], ['Masters', 4],
  ['Undergrad', 5], ['Undergraduate', 5],
  ['Other', 6],
]);

function seniority(person: { category: string; position?: string }) {
  if (person.position === 'Director') return 0;
  return seniorityByCategory.get(person.category.replace(/ Alumni$/, '')) ?? 7;
}

function frontmatter<T extends { published?: boolean }>(dir: string): { slug: string; fields: T }[] {
  return readdirSync(join(root, dir)).filter(name => name.endsWith('.md')).flatMap(filename => {
    const match = readFileSync(join(root, dir, filename), 'utf8').match(/^\s*---[^\S\n]*\n([\s\S]*?)\n---(?:\n|$)/);
    if (!match) throw new Error(`Missing frontmatter in ${dir}/${filename}`);
    const fields = load(match[1]) as T;
    return fields.published === false ? [] : [{ slug: filename.slice(0, -3), fields }];
  });
}

export const people = frontmatter<ProfilePage>('_people').map(({ slug, fields }) => {
  const info = data[fields.person_id] || {};
  const status = /Alumni/i.test(fields.category) ? 'alumni' as const : 'current' as const;
  const membership = fields.membership;
  if (membership !== undefined && (status !== 'current' || !Object.hasOwn(membershipLabels, membership))) {
    throw new Error('Invalid lab membership for ' + fields.person_id);
  }
  return {
    id: fields.person_id, slug, path: '/people/' + slug + '/', name: info.name || fields.title,
    category: fields.category.replace('Undergrad Alumni', 'Undergraduate Alumni').trim(),
    status, membership, position: status === 'current' ? fields.position?.trim() : undefined, order: fields.order ?? 99,
    currentAffiliation: alumni[fields.person_id],
    image: publicFile(info.image?.trim()) || publicFile(fields.image?.trim()),
    imageSource: webUrl(info.imageSource, labSite),
    website: webUrl(info.website || fields.website, labSite),
    websiteLabel: info.websiteLabel ?? 'Personal website',
    description: info.description || fields.description || '', topics: info.topics,
    projects: info.projects || [], papers: [...(info.papers || []), ...(fields.person_id === 'aswhite' ? ['white_aspect_2026'] : [])],
  };
}).sort((a, b) => seniority(a) - seniority(b) || a.order - b.order || a.name.localeCompare(b.name));

for (const id of Object.keys(alumni)) {
  if (!people.some(person => person.id === id && person.status === 'alumni')) {
    throw new Error('Unknown alumnus in affiliation data: ' + id);
  }
}

const summaries: Record<string, string> = {
  decomp: 'Decompositional resources for semantic annotation.',
  lofi: 'Underspecified logical representations for language meaning.',
  megaattitude: 'Lexicon-scale data on clause selection and inference.',
  pds: 'Probabilistic models of context, inference, and meaning.',
  supermereo: 'The parts of events and how language describes them.',
};

export const projects = frontmatter<ProjectPage>('_projects').map(({ slug, fields }) => ({
    id: fields.project_id, slug, path: '/projects/' + slug + '/', title: fields.title,
    description: summaries[fields.project_id] || fields.description || '',
    text: fields.text || fields.description || '', website: webUrl(fields.website, labSite),
    explorer: fields.explorer,
    topics: fields.topics,
    collaborators: fields.collaborators || [], related: fields.related_projects || [],
    papers: [...(associations[fields.project_id]?.papers || []), ...(fields.project_id === 'supermereo' ? ['white_aspect_2026'] : [])],
  })).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

const NAME_ALIASES: Record<string, string> = { 'Aaron White': 'Aaron Steven White', 'Aaron S. White': 'Aaron Steven White' };
const authorName = (raw: string) => {
  const pieces = (bibText(raw) || '').split(',').map(part => part.trim());
  const name = pieces.length >= 2 ? pieces.slice(1).concat(pieces[0]).join(' ') : pieces[0];
  return NAME_ALIASES[name] || name;
};

function linksFor(paper: LegacyPaper): RecordLink[] {
  return (paper.links || []).flatMap(link => {
    if (link.label === 'bib') return [];
    const url = webUrl(link.href, labSite);
    return url ? [{ label: plain(link.label).replace(/^pdf$/, 'PDF').replace(/^doi$/, 'DOI'), url }] : [];
  });
}

const configured = yaml<{ papers: LegacyPaper[] }>('_data/papers.yml').papers;
const aspectKey = 'white_aspect_2026';
const legacyPapers = [...new Map(configured.map(paper => [paper.bib_key, paper])).values()].flatMap(paper => {
  if (!paper.bib_key) return [];
  const filename = '/assets/bibliography/' + paper.bib_key + '.bib';
  const bib = publicFile(filename) ? readFileSync(join(root, 'public', filename), 'utf8') : '';
  const entry: BibFields | undefined = bib ? entries(bib)[0] : undefined;
  const title = bibText(entry?.TITLE) || (paper.citation !== 'bib' ? plain(paper.citation) : '');
  if (!title) {
    console.warn(`Missing usable citation for ${paper.bib_key}`);
    return [];
  }
  const authors = (entry?.AUTHOR || '').split(/\s+and\s+/i).map(authorName).filter(Boolean);
  const year = Number(entry?.YEAR || paper.bib_key.match(/\d{4}(?!.*\d)/)?.[0]) || undefined;
  const { doi, publication, source } = paperMetadata(entry?.DOI, paper.links);
  const links = linksFor(paper);
  if (doi && !links.some(link => link.label === 'DOI')) links.push({ label: 'DOI', url: 'https://doi.org/' + doi });
  const { chive, abstract, keywords } = chiveMetadata(paper.chive_uri);
  return [{
    key: paper.bib_key, path: '/papers/' + paper.bib_key + '/', title, authors, year, doi, bib,
    bibUrl: bib ? filename : undefined, venue: bibText(entry?.JOURNAL || entry?.BOOKTITLE) || publication?.venue,
    date: publication?.date, source, keywords,
    abstract: abstract || bibText(entry?.ABSTRACT), citation: paper.citation === 'bib' ? undefined : plain(paper.citation),
    license: bibText(entry?.LICENSE), links, chive,
    bibliographic: { key: paper.bib_key, type: entry?.type, volume: entry?.VOLUME || publication?.volume, issue: entry?.NUMBER || publication?.issue, pages: bibText(entry?.PAGES)?.replace(/--/g, '–') || publication?.pages, publisher: bibText(entry?.PUBLISHER) || publication?.publisher },
  }];
}).sort((a, b) => (b.year ?? 0) - (a.year ?? 0));

export type Paper = typeof legacyPapers[number];
const aspectMetadata = chiveMetadata(aspect.chiveUri, { cid: aspect.chiveCid, pds: aspect.chivePds });
const aspectEprint = aspectMetadata.chive!;
export const papers: Paper[] = [{
  key: aspectKey, path: '/papers/' + aspectKey + '/', title: aspect.title, authors: [...aspect.authors],
  year: aspect.year, venue: aspect.venue, doi: undefined, bib: '', bibUrl: undefined,
  abstract: aspectMetadata.abstract || aspectRecords.chive.abstract,
  date: undefined, source: undefined, keywords: aspectMetadata.keywords || aspectRecords.chive.keywords,
  citation: undefined, license: undefined, links: [{ label: 'Source data', url: aspect.source }], chive: aspectEprint,
  bibliographic: { key: aspectKey, type: 'inproceedings', volume: undefined, issue: undefined, pages: undefined, publisher: undefined },
}, ...legacyPapers];

export type Person = typeof people[number];
export type Project = typeof projects[number];

const profileNames: Record<string, string> = {
  'Gene Louis Kim': 'Gene Kim',
  'Venkata Subrahmanyan Govindarajan': 'Venkata Govindarajan',
  'Will Gantt': 'Will Walden',
  'William Gantt': 'Will Walden',
  'William Gantt Walden': 'Will Walden',
  'William Walden': 'Will Walden',
};
export const personForAuthor = (name: string) => people.find(person => person.name === (profileNames[name] ?? name));

export interface ResearchProduct extends Pick<CatalogRecord, 'id' | 'title' | 'url' | 'contributors'> {
  kind: 'dataset' | 'software';
  papers: Paper[];
  sourceFor?: Record<string, string>;
}

type DatasetCredit = { title: string; citations: string[]; roles?: Record<string, string>; sourceFor?: ResearchProduct['sourceFor'] };
const datasetCredits = yaml<Record<string, DatasetCredit>>('_data/dataset-credits.yml');
const datasetReleases = new Map(Object.entries(datasetCredits).map(([url, { title, citations, roles, sourceFor }]) => {
  const names = new Set(citations.flatMap(key => {
    const paper = papers.find(paper => paper.key === key);
    if (!paper) throw new Error('Unknown dataset citation ' + key + ' for ' + url);
    return paper.authors;
  }));
  const credits = new Map([...names].map(name => {
    const person = personForAuthor(name);
    const record = person ? 'person:' + person.id : undefined;
    return [record ?? name, {
      name: person?.name ?? name,
      role: (person && roles?.[person.id]) || 'Dataset paper coauthor',
      record,
    }] as const;
  }));
  return [url, { title, contributors: [...credits.values()], sourceFor }] as const;
}));

export function getProducts(source = papers): ResearchProduct[] {
  const products = new Map<string, ResearchProduct>();
  for (const paper of source) {
    for (const link of paper.links) {
      if ((paper.key === aspectKey && link.url === aspect.source) || link.url === absolute(multivent.path)) continue;
      const label = link.label.toLowerCase();
      const kinds = [
        ...(/\b(data|dataset|corpus)\b/.test(label) ? ['dataset' as const] : []),
        ...(/\b(code|software)\b/.test(label) && !/^(analysis|evaluation) code$/.test(label) ? ['software' as const] : []),
      ];
      for (const kind of kinds) {
        const id = kind + ':' + link.url;
        const product = products.get(id);
        if (product) { if (!product.papers.includes(paper)) product.papers.push(paper); continue; }
        const url = new URL(link.url);
        const slug = url.pathname.split('/').filter(Boolean)[1];
        const title = url.hostname === 'github.com' && slug && kind === 'software'
          ? slug : (kind === 'dataset' ? 'Data for ' : 'Code for ') + paper.title;
        const release = kind === 'dataset' ? datasetReleases.get(link.url) : undefined;
        products.set(id, { id, kind, title, url: link.url, papers: [paper], ...release });
      }
    }
  }
  return [...products.values()];
}

export const papersFor = (keys: string[]) => papers.filter(paper => keys.includes(paper.key));
export const peopleFor = (key: string) => people.filter(person => person.projects.includes(key));
export const projectsFor = (keys: string[]) => projects.filter(project => keys.includes(project.id));
export const projectsForPaper = (key: string) => projects.filter(project => project.papers.includes(key));
export const labAuthorsFor = (paper: Paper) => paper.authors.flatMap(name => {
  const person = personForAuthor(name);
  return person?.papers.includes(paper.key) ? [person] : [];
});
export const softwareForProject = (id: string) => softwareTools.filter(tool => tool.projects.includes(id));
export const softwareForPerson = (id: string) => softwareTools.filter(tool =>
  tool.kind !== 'Side project' && tool.credits.some(credit => credit.person === id));
export const softwareCredits = (tool: SoftwareTool) => tool.credits.map(credit => {
  const person = people.find(item => item.id === credit.person);
  if (!person) throw new Error('Unknown contributor ' + credit.person + ' for ' + tool.title);
  return { ...credit, name: person.name, path: person.path };
});

let processor: ReturnType<typeof createMarkdownProcessor> | undefined;
export async function renderMarkdown(text: string) {
  processor ??= createMarkdownProcessor({ syntaxHighlight: false });
  return (await (await processor).render(text)).code;
}

export const datasetRecord: CatalogRecord = {
  id: 'dataset:' + aspect.id, kind: 'dataset', title: aspect.title,
  url: absolute('/data/' + aspect.id + '/'), description: aspect.description, year: aspect.year,
  status: 'released', license: aspect.license, version: aspect.version, languages: aspect.languages, methods: aspect.methods,
  contributors: aspect.contributors.map(person => ({ ...person, role: 'author', record: person.name === 'Aaron Steven White' ? 'person:aswhite' : undefined })),
  relations: [{ type: 'productOf', target: 'project:supermereo' }, { type: 'relatedTo', target: 'software:layers' }, { type: 'describedBy', target: 'paper:' + aspectKey }],
  links: [{ label: 'Paper on Chive', url: aspectEprint.web }, { label: 'Source data and analysis', url: aspect.source }, { label: 'Layers corpus record', url: aspect.corpusRecordUrl }],
  provenance: { source: aspect.source, chive: aspectEprint, layers: { pds: aspect.pds, handle: aspect.handle, collection: aspect.collection, uri: aspect.corpusUri, cid: aspect.corpusCid }, derivedFrom: [aspect.layersCatalogUri, aspect.layersEprintUri, ...aspect.ontologyRefs] },
};

const multiventPaper = papers.find(paper => paper.key === multivent.paper)!;
export const multiventRecord: CatalogRecord = {
  id: 'dataset:' + multivent.id, kind: 'dataset', title: multivent.title,
  url: absolute(multivent.path), description: multivent.description, year: multiventPaper.year,
  status: 'released', methods: multivent.methods,
  contributors: labAuthorsFor(multiventPaper).map(person => ({ name: person.name, role: 'Benchmark paper coauthor', record: 'person:' + person.id })),
  relations: [{ type: 'productOf', target: 'project:' + multivent.project }, { type: 'describedBy', target: 'paper:' + multivent.paper }],
  links: [{ label: 'Dataset on Hugging Face', url: multivent.repository }],
  provenance: { source: multivent.repository },
};
export const datasets = [datasetRecord, multiventRecord];
export const datasetsFor = (type: 'productOf' | 'describedBy', target: string) =>
  datasets.filter(dataset => dataset.relations?.some(relation => relation.type === type && relation.target === target));

export function getCatalog(): CatalogRecord[] {
  const researchProducts = getProducts();
  const catalogPeople: CatalogRecord[] = people.map(person => ({
    id: 'person:' + person.id, kind: 'person', title: person.name, url: absolute(person.path),
    description: plain(person.description), status: person.status, category: person.category, role: person.position,
    membership: person.membership, currentAffiliation: person.currentAffiliation, topics: person.topics,
    links: person.website || (person.image && person.imageSource) ? [
      ...(person.website ? [{ label: 'Website', url: person.website }] : []),
      ...(person.image && person.imageSource ? [
        { label: 'Portrait', url: absolute(person.image) },
        { label: 'Portrait source', url: person.imageSource },
      ] : []),
    ] : undefined,
    relations: [
      ...projectsFor(person.projects).map(project => ({ type: 'memberOf' as const, target: 'project:' + project.id })),
      ...papersFor(person.papers).map(paper => ({ type: 'authored' as const, target: 'paper:' + paper.key })),
      ...softwareForPerson(person.id).map(tool => ({ type: 'relatedTo' as const, target: 'software:' + tool.id })),
    ],
  }));
  const catalogProjects: CatalogRecord[] = projects.map(project => ({
    id: 'project:' + project.id, kind: 'project', title: project.title,
    url: absolute(project.path), description: project.description, topics: project.topics,
    links: [...(project.website ? [{ label: 'Website', url: project.website }] : []), ...(project.explorer ? [project.explorer] : []), ...project.collaborators],
    relations: [
      ...peopleFor(project.id).map(person => ({ type: 'hasMember' as const, target: 'person:' + person.id })),
      ...papersFor(project.papers).map(paper => ({ type: 'hasProduct' as const, target: 'paper:' + paper.key })),
      ...researchProducts.filter(product => product.papers.some(paper => project.papers.includes(paper.key)))
        .map(product => ({ type: 'hasProduct' as const, target: product.id })),
      ...datasetsFor('productOf', 'project:' + project.id).map(dataset => ({ type: 'hasProduct' as const, target: dataset.id })),
      ...softwareForProject(project.id).map(tool => ({ type: 'relatedTo' as const, target: 'software:' + tool.id })),
      ...(project.explorer ? [{ type: 'exploredBy' as const, target: project.explorer.url }] : []),
      ...projectsFor(project.related).map(item => ({ type: 'relatedTo' as const, target: 'project:' + item.id })),
    ],
  }));
  const catalogPapers: CatalogRecord[] = papers.map(paper => ({
    id: 'paper:' + paper.key, kind: 'paper', title: paper.title, url: absolute(paper.path),
    description: paper.citation, abstract: paper.abstract, year: paper.year, venue: paper.venue, license: paper.license,
    date: paper.date, topics: paper.keywords,
    bibliographic: paper.bibliographic, links: paper.links,
    identifiers: [
      { scheme: 'bibtex', value: paper.key },
      ...(paper.doi ? [{ scheme: 'doi' as const, value: paper.doi }] : []),
      ...(paper.chive ? [{ scheme: 'at-uri' as const, value: paper.chive.uri }] : []),
    ],
    contributors: paper.authors.map(name => {
      const person = personForAuthor(name);
      return { name, role: 'author', record: person?.papers.includes(paper.key) ? 'person:' + person.id : undefined };
    }),
    relations: [
      ...projectsForPaper(paper.key).map(project => ({ type: 'productOf' as const, target: 'project:' + project.id })),
      ...datasetsFor('describedBy', 'paper:' + paper.key).map(dataset => ({ type: 'relatedTo' as const, target: dataset.id })),
    ],
    provenance: paper.chive || paper.source ? { chive: paper.chive, source: paper.source } : undefined,
  }));
  const catalogSoftware: CatalogRecord[] = softwareTools.map(tool => ({
    id: 'software:' + tool.id, kind: 'software', title: tool.title,
    url: absolute(tool.path), description: tool.description, category: tool.kind, license: tool.license,
    languages: tool.languages.map(([name]) => name),
    identifiers: [{ scheme: 'github', value: tool.repo }],
    links: [
      ...(tool.website ? [{ label: 'Website', url: tool.website }] : []),
      { label: 'Source code', url: tool.repository },
      ...(tool.revision ? [{ label: 'Repository revision', url: tool.repository + '/tree/' + tool.revision }] : []),
    ],
    contributors: softwareCredits(tool).map(credit => ({ name: credit.name, role: credit.role, record: 'person:' + credit.person })),
    relations: [
      ...tool.projects.map(id => ({ type: 'relatedTo' as const, target: 'project:' + id })),
      ...tool.papers.map(key => ({ type: 'relatedTo' as const, target: 'paper:' + key })),
      ...tool.datasets.map(id => ({ type: 'relatedTo' as const, target: 'dataset:' + id })),
    ],
    provenance: { source: tool.repository },
  }));
  const products: CatalogRecord[] = researchProducts.map(product => ({
    id: product.id, kind: product.kind, title: product.title, url: product.url,
    contributors: product.contributors,
    relations: [
      ...product.papers.map(paper => ({ type: 'describedBy' as const, target: 'paper:' + paper.key })),
      ...Object.entries(product.sourceFor ?? {}).map(([url, description]) => ({ type: 'sourceOf' as const, target: 'dataset:' + url, description })),
      ...projects.filter(project => product.papers.some(paper => project.papers.includes(paper.key)))
        .map(project => ({ type: 'productOf' as const, target: 'project:' + project.id })),
    ],
    provenance: { source: product.url },
  }));
  return [...catalogPeople, ...catalogProjects, ...catalogPapers, ...datasets, ...catalogSoftware, ...products]
    .map(record => {
      const funding = fundingFor(record.id);
      return funding.length ? { ...record, funding } : record;
    });
}

const typeLabels = { person: 'Person', project: 'Project', paper: 'Paper', talk: 'Talk', software: 'Code', dataset: 'Dataset', explorer: 'Explorer' };

export const searchRecordFields = [
  'description', 'abstract', 'category', 'status', 'membership', 'license', 'topics', 'funding', 'methods',
  'identifiers', 'contributors', 'role', 'currentAffiliation', 'year', 'venue', 'links',
] as const satisfies readonly (keyof CatalogRecord)[];
type SearchRecord = Pick<CatalogRecord, 'id' | 'kind' | 'title' | 'url' | typeof searchRecordFields[number]>;

export function getSearchItems(catalogue: SearchRecord[]): SearchItem[] {
  const records = catalogue.filter(record => record.kind !== 'software').map(record => ({
    type: typeLabels[record.kind], title: record.title, url: record.url.replace(labSite, ''),
    description: [record.role, record.membership && membershipLabels[record.membership], record.currentAffiliation?.role, record.currentAffiliation?.organization, record.contributors?.map(person => person.name).join(', '), record.year, record.venue].filter(Boolean).join(' / ') || record.description,
    keywords: [record.description, record.abstract, record.category, record.status, record.license, record.topics?.join(' '), record.funding?.map(item => [item.name, item.program, item.award].filter(Boolean).join(' ')).join(' '), record.methods?.join(' '), record.identifiers?.map(item => item.value).join(' '), record.kind === 'project' && record.links?.map(link => [link.label, link.url].join(' ')).join(' ')].filter(Boolean).join(' '),
  }));
  return [
    ...[['Home', '/'], ['People', '/people/'], ['Research projects', '/projects/'], ['Papers', '/papers/'], ['Code', '/code/'], ['Dataset catalogue', '/data/']].map(([title, url]) => ({ type: 'Page', title, url })),
    ...records,
    ...softwareTools.map(tool => ({
      type: 'Code', title: tool.title, description: tool.description, url: tool.path,
      keywords: [tool.repo, tool.context, ...softwareCredits(tool).map(credit => credit.name), ...projectsFor(tool.projects).map(project => project.title)].filter(Boolean).join(' '),
    })),
    { type: 'Explorer', title: 'Research connections', keywords: 'Code connections graph people projects papers datasets software', url: connectionsPath },
    { type: 'Explorer', title: 'Software languages', url: '/code/languages/' },
  ];
}
