import { execFileSync } from 'node:child_process';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const snapshot = new URL('../src/data/software-metadata.json', import.meta.url);
const tools = JSON.parse(readFileSync(new URL('../src/data/software.json', import.meta.url), 'utf8'));
const previous = JSON.parse(readFileSync(snapshot, 'utf8'));
const extensions = { TypeScript: /\.(ts|tsx|mts|cts)$/, Python: /\.(py|pyw)$/ };

function github(endpoint) {
  return JSON.parse(execFileSync('gh', ['api', endpoint], { encoding: 'utf8', timeout: 40000, maxBuffer: 16 * 1024 * 1024 }));
}

function validate(repositories) {
  if (Object.keys(repositories).length !== tools.length) throw new Error('Refresh the lab software snapshot after editing software.json.');
  for (const { id, repo } of tools) {
    const row = repositories[id];
    if (row?.repo !== repo || !/^[0-9a-f]{40}$/.test(row.revision)
      || !row.languages || typeof row.languages !== 'object'
      || Object.values(row.languages).some(bytes => !Number.isSafeInteger(bytes) || bytes <= 0)) {
      throw new Error('Invalid software metadata for ' + id);
    }
  }
}

if (process.argv.includes('--check')) {
  validate(previous.repositories);
  console.log('Validated ' + tools.length + ' lab software records.');
} else {
  const repositories = {};
  for (const { id, repo, languageExclusions } of tools) {
    const endpoint = 'repos/' + repo;
    const info = github(endpoint);
    if (info.visibility !== 'public' || info.private !== false) throw new Error('Expected public software repository ' + repo);
    const ref = github(endpoint + '/git/ref/heads/' + encodeURIComponent(info.default_branch)).object.sha;
    const languages = github(endpoint + '/languages');
    if (languageExclusions) {
      const tree = github(endpoint + '/git/trees/' + ref + '?recursive=1');
      if (tree.truncated) throw new Error('Cannot audit a truncated file tree for ' + repo);
      for (const [language, prefixes] of Object.entries(languageExclusions)) {
        if (!extensions[language]) throw new Error('Missing file extensions for ' + language);
        if (!languages[language]) continue;
        const eligible = tree.tree.filter(file => file.type === 'blob' && file.mode !== '120000' && extensions[language].test(file.path));
        const excludedBytes = eligible.filter(file => prefixes.some(prefix => file.path.startsWith(prefix))).reduce((sum, file) => sum + file.size, 0);
        const eligibleBytes = eligible.reduce((sum, file) => sum + file.size, 0);
        // Bound corrections because GitHub may already omit some of these generated files.
        languages[language] = Math.min(languages[language], Math.max(eligibleBytes, languages[language]) - excludedBytes);
      }
    }
    repositories[id] = {
      repo, revision: ref, license: info.license?.spdx_id === 'NOASSERTION' ? undefined : info.license?.spdx_id,
      languages: Object.fromEntries(Object.entries(languages).filter(([, bytes]) => bytes > 0).sort()),
    };
  }
  validate(repositories);
  if (JSON.stringify(previous.repositories) !== JSON.stringify(repositories)) {
    const temporary = new URL(snapshot.href + '.tmp');
    writeFileSync(temporary, JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), repositories }, null, 2) + '\n');
    renameSync(temporary, snapshot);
  }
  console.log('Refreshed ' + tools.length + ' lab software records.');
}
