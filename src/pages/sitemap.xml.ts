import { datasets, labSite, papers, people, projects } from '../lib/lab';
import { softwareTools } from '../lib/software';
import { connectionsPath } from '../lib/connections';
export function GET() {
  const paths = ['/', '/people/', '/projects/', '/papers/', '/code/', connectionsPath, '/code/languages/', '/data/',
    ...datasets.map(dataset => new URL(dataset.url).pathname),
    ...[...papers, ...people, ...projects, ...softwareTools].map(entry => entry.path)];
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + paths.map(path => '<url><loc>' + new URL(path, labSite).href + '</loc></url>').join('\n') + '\n</urlset>\n', { headers: { 'Content-Type': 'application/xml' } });
}
