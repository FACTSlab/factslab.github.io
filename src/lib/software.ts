import entries from '../data/software.json';
import snapshot from '../data/software-metadata.json';

interface SoftwareEntry {
  id: string;
  title: string;
  kind: 'Application' | 'Library' | 'Side project';
  repo: string;
  website?: string;
  description: string;
  context?: string;
  projects?: string[];
  papers?: string[];
  datasets?: string[];
  credits?: { person: string; role: string }[];
}

type RepositoryMetadata = { languages: Record<string, number>; license?: string; revision: string };
const metadata: Record<string, RepositoryMetadata> = snapshot.repositories;
export const softwareSnapshotDate = snapshot.retrieved;

export const softwareTools = (entries as SoftwareEntry[]).map(tool => ({
  ...tool,
  title: tool.title.toLowerCase(),
  path: '/code/' + tool.id + '/',
  repository: 'https://github.com/' + tool.repo,
  projects: tool.projects || [],
  papers: tool.papers || [],
  datasets: tool.datasets || [],
  credits: tool.credits || [],
  languages: Object.entries(metadata[tool.id]?.languages || {}).sort((a, b) => b[1] - a[1]),
  license: metadata[tool.id]?.license,
  revision: metadata[tool.id]?.revision,
}));

export type SoftwareTool = typeof softwareTools[number];
