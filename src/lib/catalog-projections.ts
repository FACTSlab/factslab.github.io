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
type FieldMapping = Readonly<Record<string, keyof CatalogRecord>>;
type ProjectedRecord<Fields extends FieldMapping> = Pick<CatalogRecord, CoreField> &
  { [Key in keyof Fields]?: CatalogRecord[Fields[Key]] };

export function projectCatalogue<const Field extends keyof CatalogRecord>(fields: readonly Field[]) {
  const mapping = Object.fromEntries(fields.map(field => [field, field])) as { [Key in Field]: Key };
  return mapCatalogue(mapping) as Promise<Pick<CatalogRecord, Field | CoreField>[]>;
}

export async function mapCatalogue<const Fields extends FieldMapping>(fields: Fields) {
  const catalogue = await validatedCatalogue();
  const properties = Object.fromEntries([...coreFields.map(field => [field, field] as const), ...Object.entries(fields)].map(([alias, field]) => {
    const property = recordSchema.properties![field];
    if (!property) throw new Error('Unknown catalogue field in projection: ' + field);
    return [alias, property];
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
    const recordVertex = 'root.records:items';
    const sourceVertex = (id: string) => id.replace(/^root\.records:items\.([^.:]+)/, (prefix, field: string) =>
      Object.hasOwn(fields, field) ? recordVertex + '.' + fields[field] : prefix);
    let builder = engine.migration(source, target);
    for (const id of Object.keys(target.vertices)) builder = builder.map(sourceVertex(id), id);
    const sourceEdges = new Map(source.edges.map(edge => [edgeKey(edge), edge]));
    for (const edge of target.edges) {
      const original = sourceEdges.get(edgeKey({
        ...edge,
        src: sourceVertex(edge.src),
        tgt: sourceVertex(edge.tgt),
        name: edge.src === recordVertex && edge.name && Object.hasOwn(fields, edge.name) ? fields[edge.name] : edge.name,
      }));
      if (!original) throw new Error('Catalogue projection has no source edge for ' + edgeKey(edge));
      builder = builder.mapEdge(original, edge);
    }
    const migration = builder.compile();
    handles.push(migration);
    const view = migration.liftJson(catalogue, 'root') as { records: ProjectedRecord<Fields>[] };
    const validation = engine.parseJson(target, JSON.stringify(view)).validate();
    if (!validation.isValid) throw new Error('Invalid research catalogue projection: ' + validation.errors.join(', '));
    return view.records;
  });
}
