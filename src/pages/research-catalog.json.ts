import { catalogResponse } from '../lib/catalog';
import { validatedCatalogue } from '../lib/catalog-projections';

export async function GET() {
  const { site, records } = await validatedCatalogue();
  return catalogResponse(site, records);
}
