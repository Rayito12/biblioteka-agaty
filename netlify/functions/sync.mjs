import { getStore } from '@netlify/blobs';

const VAULT_REGEX = /^[a-f0-9]{16,64}$/;

const corsHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(req.url);
  const vault = url.searchParams.get('vault') ?? '';
  if (!VAULT_REGEX.test(vault)) {
    return new Response(JSON.stringify({ error: 'Invalid vault id' }), {
      status: 400,
      headers: corsHeaders,
    });
  }

  const store = getStore('agata-library');
  const key = `vault-${vault}`;

  if (req.method === 'GET') {
    const data = await store.get(key, { type: 'text' });
    return new Response(
      data ?? JSON.stringify({ books: [], goals: {}, updatedAt: 0 }),
      { status: 200, headers: corsHeaders },
    );
  }

  if (req.method === 'PUT') {
    try {
      const payload = await req.json();
      if (!payload || !Array.isArray(payload.books) || typeof payload.goals !== 'object') {
        return new Response(JSON.stringify({ error: 'Invalid payload' }), {
          status: 400,
          headers: corsHeaders,
        });
      }
      await store.setJSON(key, payload);
      return new Response(
        JSON.stringify({ ok: true, updatedAt: payload.updatedAt ?? Date.now() }),
        { status: 200, headers: corsHeaders },
      );
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
        status: 400,
        headers: corsHeaders,
      });
    }
  }

  return new Response(JSON.stringify({ error: 'Method not allowed' }), {
    status: 405,
    headers: corsHeaders,
  });
}
