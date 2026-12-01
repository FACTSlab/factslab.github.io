# FACTS.lab

The static Astro site for the Formal and Computational Semantics Lab at the University of Rochester.

## Development

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
npm run build
npm run preview
```

## Editing records

- Add a profile in `_people/` and give it the same `person_id` as the entry in `_data/people.yml`. Put its portrait in `public/assets/images/people/`. The profile file supplies the title, category, position, and sort order. The YAML entry supplies the longer biography, website, project IDs, and publication keys.
- Add a project in `_projects/`. Its frontmatter supplies the title, summary, and Markdown description. Link publication keys in `_data/research.yml`. Each profile lists its project IDs in `_data/people.yml`.
- Add a paper to `_data/papers.yml` and its BibTeX entry to `public/assets/bibliography/`. Use `chive_uri` when a Chive eprint is available. Label the paper’s related outputs as `data`, `code`, or `data + code` to index them in the project, code, and data views.
- Update `src/lib/research-stack.ts` for the shared infrastructure projects and the pinned Layers release. Match changes in the personal site when they affect the same records.

## Dataset explorers

The explorer on `/data/aspect-is-not-fixed/` is a static script in `public/data/aspect-is-not-fixed/`. It reads `data.json`, `models.json`, and `layers.json` from the same directory, which are copies of the released data, so the page loads without querying the Layers accounts. To rebuild them from a checkout of [aspect-is-not-fixed](https://github.com/SuperMereo/aspect-is-not-fixed):

```bash
python3 scripts/aspect-is-not-fixed/build_aspect_is_not_fixed.py <checkout>
python3 scripts/aspect-is-not-fixed/check_aspect_is_not_fixed.py <checkout>
Rscript scripts/aspect-is-not-fixed/export_models.R <checkout>
```

The first script writes `data.json` from the released responses and measures, and the second compares it with them. The third writes `models.json` and needs the fits that `analysis/reproduce.ipynb` saves. `build_aspect_layers.py` writes `layers.json` from snapshots that `snapshot_layers.py` takes of the published records.

The build generates profiles, project pages, publication pages, a sitemap, search, and the [research catalogue](DESIGN.md). GitHub Pages serves `dist/` from the master workflow.
