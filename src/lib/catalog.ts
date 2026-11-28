const schemaUrl = '/research-catalog.schema.json';

export type RecordKind = 'person' | 'project' | 'paper' | 'talk' | 'software' | 'dataset' | 'explorer';
export type LabMembership = 'primary' | 'affiliate';

export interface Funding {
  name: string;
  program?: string;
  award?: string;
  url?: string;
  title?: string;
  awardType?: string;
  amount?: number;
  currency?: string;
  startDate?: string;
  endDate?: string;
  directorate?: string;
  division?: string;
  spendingEndDate?: string;
  spendingUrl?: string;
}
export interface RecordLink { label: string; url: string; mediaType?: string }
export interface CurrentAffiliation {
  role: string;
  organization?: string;
  source: string;
  checked: string;
}
export interface CatalogRelation { type: 'memberOf' | 'hasMember' | 'hasProduct' | 'productOf' | 'authored' | 'cites' | 'describedBy' | 'sourceOf' | 'exploredBy' | 'relatedTo'; target: string; description?: string }
export interface CatalogRecord {
  id: string;
  kind: RecordKind;
  title: string;
  url: string;
  description?: string;
  abstract?: string;
  date?: string;
  year?: number;
  venue?: string;
  status?: 'current' | 'alumni' | 'archived' | 'released' | 'in-development';
  role?: string;
  membership?: LabMembership;
  currentAffiliation?: CurrentAffiliation;
  category?: string;
  license?: string;
  funding?: Funding[];
  version?: string;
  languages?: readonly string[];
  methods?: readonly string[];
  topics?: readonly string[];
  bibliographic?: { key?: string; type?: string; volume?: string; issue?: string; pages?: string; publisher?: string };
  contributors?: { name: string; role: string; record?: string; orcid?: string; affiliation?: string }[];
  relations?: CatalogRelation[];
  identifiers?: { scheme: 'doi' | 'bibtex' | 'at-uri' | 'orcid' | 'github' | 'url'; value: string }[];
  links?: RecordLink[];
  provenance?: {
    source?: string;
    snapshot?: string;
    derivedFrom?: string[];
    layers?: { pds: string; collection: string; handle?: string; uri?: string; cid?: string; projection?: string; manifest?: string };
    chive?: { uri: string; cid?: string; pds?: string; web?: string };
  };
}

export function webUrl(value: string | undefined | null, base: string): string | undefined {
  if (!value?.trim()) return;
  try {
    const url = new URL(value, base);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {}
}

export function validateCatalogReferences(records: CatalogRecord[]) {
  const byId = new Map(records.map(record => [record.id, record]));
  if (byId.size !== records.length) throw new Error('Research record IDs must be unique');
  for (const { id, kind, relations, contributors } of records) {
    for (const { type, target } of relations || []) {
      if (!byId.has(target) && !/^https:\/\//.test(target)) throw new Error(`Unknown research record ${target} linked from ${id}`);
      if (type === 'sourceOf' && (kind !== 'dataset' || byId.get(target)?.kind !== 'dataset' || id === target)) {
        throw new Error(`Invalid dataset lineage from ${id} to ${target}`);
      }
    }
    for (const credit of contributors || []) {
      if (credit.record && byId.get(credit.record)?.kind !== 'person') {
        throw new Error(`Invalid contributor record ${credit.record} linked from ${id}`);
      }
    }
  }
}

export function catalogResponse(site: string, records: CatalogRecord[]) {
  return new Response(JSON.stringify({ version: 1, site, records }, null, 2) + '\n', {
    headers: {
      'Content-Type': 'application/json',
      Link: `<${schemaUrl}>; rel="describedby", </research-catalog.panproto.json>; rel="describedby"`,
    },
  });
}

export function citeChive(raw: string | undefined): { uri: string; web: string } | undefined {
  if (!raw || !/^at:\/\/(?:did:[a-z0-9]+:[a-zA-Z0-9._:%-]+|[a-zA-Z0-9.-]+)\/pub\.chive\.eprint\.submission\/[A-Za-z0-9._~:-]+$/.test(raw)) return;
  return { uri: raw, web: 'https://chive.pub/eprints/' + encodeURIComponent(raw) };
}
