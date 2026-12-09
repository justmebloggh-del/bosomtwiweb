// Vercel Edge Function. Logic: src/lib/server/pushHandlers.ts
import { handleSubscribe } from '../../src/lib/server/pushHandlers';

export const config = { runtime: 'edge' };
export default function handler(request: Request): Promise<Response> {
  return handleSubscribe(request);
}
