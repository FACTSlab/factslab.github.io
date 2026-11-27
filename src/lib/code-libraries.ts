import { infrastructure } from './research-stack';

const personalCode = 'https://aaronstevenwhite.io/code/';
export const codeConnections = (project?: string) =>
  personalCode + 'connections/' + (project ? '?' + new URLSearchParams({ node: 'project:' + project }) : '');

const external = [
  { title: 'Decomp', id: 'decompositional-semantics-initiative/decomp', description: 'Tools for working with the Universal Decompositional Semantics annotations.' },
  { title: 'Bead', id: 'factslab/bead', description: 'A Python framework for large-scale linguistic judgment experiments.' },
  { title: 'Glazing', id: 'factslab/glazing', description: 'Data models for syntactic and semantic frame ontologies.' },
  { title: 'LoFI', id: 'logical-form-induction/lofi', description: 'A framework for inducing typed logical forms from annotated language.' },
  { title: 'PDS', id: 'probabilistic-dynamic-semantics/pds', description: 'Haskell library for probabilistic semantic grammars.' },
  { title: 'LAIRS', id: 'layers-pub/lairs', description: 'A read/write client library for Layers datasets.' },
];
export const labLibraries = [
  ...external.map(item => ({ title: item.title, description: item.description, path: personalCode + 'repos/' + item.id + '/' })),
  ...infrastructure.filter(tool => tool.id === 'layers' || tool.id === 'panproto')
    .map(tool => ({ ...tool, path: '/code/' + tool.id + '/' })),
];
