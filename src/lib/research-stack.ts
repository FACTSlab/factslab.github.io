export const aspect = {
  id: 'aspect-is-not-fixed',
  title: 'Aspect is not a fixed property of linguistic expressions',
  description: 'Responses to 312 event descriptions headed by 40 English verbs, from two experiments on telicity and durativity and one on the similarity of event descriptions.',
  authors: ['Aaron Steven White', 'Scott Grimm', 'Lelia Glass'],
  year: 2026,
  license: 'CC BY-SA 4.0',
  source: 'https://github.com/SuperMereo/aspect-is-not-fixed',
  corpusRecordUrl: 'https://repo.layers.pub/xrpc/com.atproto.repo.getRecord?repo=did%3Aplc%3Akxbio5mxtok3rxzesj6gmikn&collection=pub.layers.corpus.corpus&rkey=90b718bd94108f028b5a5419',
  handle: 'corpus.aspect-is-not-fixed.eng.repo.factslab.io',
  pds: 'https://repo.layers.pub',
  collection: 'pub.layers.corpus.corpus',
  corpusUri: 'at://did:plc:kxbio5mxtok3rxzesj6gmikn/pub.layers.corpus.corpus/90b718bd94108f028b5a5419',
  corpusCid: 'bafyreibei5hzf2mgtzsc3ypxvny4m3yiavhkicahbbl7kmlotauu3x6bie',
  layersEprintUri: 'at://did:plc:icpdtdd33l2vdmnxqu7a6qgj/pub.layers.eprint.eprint/d37f6dd201a1dedb8566fe87',
  layersCatalogUri: 'at://did:plc:jpeizx4t6kfqdwogd3vnzejq/pub.layers.catalog.collection/225e8b820135b752372bd226',
  chiveUri: 'at://did:plc:34mbm5v3umztwvvgnttvcz6e/pub.chive.eprint.submission/3n35m52m6ls2h',
  chiveCid: 'bafyreidpp77xp7ukvlebrjsa4miok3nrz5qxy7f6rtntjbah4vythjfuja',
  chivePds: 'https://morel.us-east.host.bsky.network',
  venue: "Proceedings of Experiments in Linguistic Meaning (ELM 4)",
  contributors: [
    {
      "name": "Aaron Steven White",
      "affiliation": "University of Rochester",
      "orcid": "https://orcid.org/0000-0003-0057-9246"
    },
    {
      "name": "Scott Grimm",
      "affiliation": "University of Rochester",
      "orcid": "https://orcid.org/0000-0002-0358-5038"
    },
    {
      "name": "Lelia Glass",
      "affiliation": "Georgia Institute of Technology",
      "orcid": "https://orcid.org/0000-0003-0428-7785"
    }
  ],
  version: '1.0.0',
  expressionCount: 3516,
  ontologyRefs: ["at://did:plc:djqu4jesxmvvedg5n4ktewls/pub.layers.ontology.ontology/47dcb8cc2b08556f3f668b41","at://did:plc:aowbms64bhay5uiwj2w6wmy2/pub.layers.ontology.ontology/f108c4ed42756c470d4ff321"],
  languages: ['eng'],
  methods: ['Telicity judgments', 'Durativity judgments', 'Similarity judgments'],
} as const;

export const multivent = {
  id: 'multivent-raw',
  title: 'MultiVENT-Raw',
  description: 'Multilingual video with relevance judgments and annotated key facts for event-centered retrieval and report generation.',
  project: 'multivent',
  paper: 'kriz_multivent-raw_2026',
  path: '/data/multivent-raw/',
  repository: 'https://huggingface.co/datasets/hltcoe/multivent-raw',
  methods: ['Video retrieval', 'Report generation'],
  videos: 118791,
  hours: 5353,
  topics: 130,
  queries: 222,
} as const;
