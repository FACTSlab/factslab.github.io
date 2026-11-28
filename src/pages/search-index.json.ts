import { getSearchItems, searchRecordFields } from '../lib/lab';
import { projectCatalogue } from '../lib/catalog-projections';

export async function GET() {
  const records = await projectCatalogue(searchRecordFields);
  return new Response(JSON.stringify(getSearchItems(records)), { headers: { 'Content-Type': 'application/json' } });
}
