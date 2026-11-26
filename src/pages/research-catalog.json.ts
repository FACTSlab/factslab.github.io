import { catalogResponse } from '../lib/catalog';
import { getCatalog, labSite } from '../lib/lab';

export function GET() {
  return catalogResponse(labSite, getCatalog());
}
