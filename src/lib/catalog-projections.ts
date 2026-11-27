import { Panproto, type BuiltSchema, type Edge } from '@panproto/core';
import definition from '../../schemas/research-catalog.schema.json';
import { validateCatalogReferences, type CatalogRecord } from './catalog';
import { getCatalog, labSite } from './lab';

type Schema = {
  $ref?: string;
  properties?: Record<string, Schema>;
  items?: Schema;
  [keyword: string]: unknown;
};

const { $defs: definitions, ...publicSchema } = definition;
const definitionsByName: Record<string, Schema> = definitions;

// Resolve shared definitions so Panproto can construct instances on the concrete schema vertices.
function inlineReferences(schema: Schema): Schema {
  if (schema.$ref) {
    const name = schema.$ref.replace(/^#\/\$defs\//, '');
    const target = definitionsByName[name];
    if (!target || name === schema.$ref) throw new Error('Unresolved catalogue schema reference ' + schema.$ref);
    return inlineReferences(target);
  }
  return {
    ...schema,
    ...(schema.properties && {
      properties: Object.fromEntries(Object.entries(schema.properties).map(([name, property]) => [name, inlineReferences(property)])),
    }),
    ...(schema.items && { items: inlineReferences(schema.items) }),
  };
}

const fullSchema = inlineReferences(publicSchema);
const listSchema = fullSchema.properties!.records;
const recordSchema = listSchema.items!;
const coreFields = ['id', 'kind', 'title', 'url'] as const;
const edgeKey = ({ src, tgt, kind, name }: Edge) => JSON.stringify([src, tgt, kind, name]);

let validated: Promise<{ version: 1; site: string; records: CatalogRecord[] }> | undefined;

async function withCatalogueSchema<T>(work: (engine: Panproto, schema: BuiltSchema, handles: Disposable[]) => T): Promise<T> {
  const engine = await Panproto.init();
  const handles: Disposable[] = [engine];
  try {
    const schema = engine.parseSchemaDocument('json-schema', fullSchema);
    handles.push(schema);
    return work(engine, schema, handles);
  } finally {
    for (const handle of handles.reverse()) handle[Symbol.dispose]();
  }
}

export function validatedCatalogue() {
  return validated ??= withCatalogueSchema((engine, schema) => {
    const catalogue = { version: 1 as const, site: labSite, records: getCatalog() };
    const validation = engine.parseJson(schema, JSON.stringify(catalogue)).validate();
    if (!validation.isValid) throw new Error('Invalid research catalogue: ' + validation.errors.join(', '));
    validateCatalogReferences(catalogue.records);
    return catalogue;
  });
}

type CoreField = typeof coreFields[number];
export async function projectCatalogue<const Field extends keyof CatalogRecord>(fields: readonly Field[]) {
  const catalogue = await validatedCatalogue();
  const properties = Object.fromEntries([...coreFields, ...fields].map(field => {
    const property = recordSchema.properties![field];
    if (!property) throw new Error('Unknown catalogue field in projection: ' + field);
    return [field, property];
  }));
  const projection = {
    ...fullSchema,
    properties: {
      ...fullSchema.properties,
      records: { ...listSchema, items: { ...recordSchema, properties } },
    },
  };

  return withCatalogueSchema((engine, source, handles) => {
    const target = engine.parseSchemaDocument('json-schema', projection);
    handles.push(target);
    let builder = engine.migration(source, target);
    for (const id of Object.keys(target.vertices)) builder = builder.map(id, id);
    const sourceEdges = new Map(source.edges.map(edge => [edgeKey(edge), edge]));
    for (const edge of target.edges) {
      const original = sourceEdges.get(edgeKey(edge));
      if (!original) throw new Error('Catalogue projection has no source edge for ' + edgeKey(edge));
      builder = builder.mapEdge(original, edge);
    }
    const migration = builder.compile();
    handles.push(migration);
    const view = migration.liftJson(catalogue, 'root') as { records: Pick<CatalogRecord, Field | CoreField>[] };
    return view.records;
  });
}
