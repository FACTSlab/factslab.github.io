import { getSearchItems } from '../lib/lab';

export function GET() {
  return new Response(JSON.stringify(getSearchItems()), { headers: { 'Content-Type': 'application/json' } });
}
