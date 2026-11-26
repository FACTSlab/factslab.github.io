import { labSite, papers, people, projects, softwareTools } from '../lib/lab';
export function GET() {
  const paths = ['/', '/people/', '/projects/', '/papers/', '/code/', '/data/', '/data/aspect-is-not-fixed/', ...[...papers, ...people, ...projects, ...softwareTools].map(entry => entry.path)];
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + paths.map(path => '<url><loc>' + new URL(path, labSite).href + '</loc></url>').join('\n') + '\n</urlset>\n', { headers: { 'Content-Type': 'application/xml' } });
}
