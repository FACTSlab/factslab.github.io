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

const applications = [
  { id: 'fovea', title: 'FOVEA', repo: 'parafovea/fovea', description: 'Tools for developing annotation ontologies and annotating video.' },
  { id: 'protolab', title: 'ProtoLab', repo: 'panproto/protolab', description: 'A visual editor for bidirectional data transformations.' },
  { id: 'fieldwork', title: 'Fieldwork', repo: 'idiolect-dev/fieldwork', description: 'A workshop for community schema curation on AT Protocol.' },
  { id: 'connotate', title: 'Connotate', repo: 'connotate/connotate', description: 'A browser application for text annotation.' },
  { id: 'cospan', title: 'Cospan', repo: 'cospan-dev/cospan', description: 'Federated code collaboration and structural version control on AT Protocol.' },
];
const chive = infrastructure.find(tool => tool.id === 'chive')!;
export const labApplications = [
  { id: chive.id, title: chive.title, description: chive.description, path: '/code/chive/', repository: chive.repository },
  ...applications.map(app => ({ ...app, path: personalCode + 'repos/' + app.repo + '/', repository: 'https://github.com/' + app.repo })),
];
