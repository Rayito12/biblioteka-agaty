import fs from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';

const VAULT_REGEX = /^[a-f0-9]{16,64}$/;

/**
 * Local Vite middleware providing `/api/sync` for iPhone/iPad testing over Wi-Fi.
 */
export function viteSyncPlugin(): Plugin {
  const dataDir = path.resolve(process.cwd(), '.sync-data');

  return {
    name: 'biblioteka-agaty-sync',
    configureServer(server) {
      server.middlewares.use('/api/sync', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        const url = new URL(req.url ?? '/', 'http://localhost');
        const vault = url.searchParams.get('vault') ?? '';
        if (!VAULT_REGEX.test(vault)) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Nieprawidłowy identyfikator skarbca.' }));
          return;
        }

        const filePath = path.join(dataDir, `${vault}.json`);

        if (req.method === 'GET') {
          try {
            const raw = await fs.readFile(filePath, 'utf8');
            res.statusCode = 200;
            res.end(raw);
          } catch (err) {
            const code = (err as NodeJS.ErrnoException).code;
            if (code === 'ENOENT') {
              res.statusCode = 200;
              res.end(JSON.stringify({ books: [], goals: {}, updatedAt: 0 }));
              return;
            }
            res.statusCode = 500;
            res.end(JSON.stringify({ error: 'Błąd odczytu danych synchronizacji.' }));
          }
          return;
        }

        if (req.method === 'PUT') {
          try {
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            const body = Buffer.concat(chunks).toString('utf8');
            const parsed = JSON.parse(body) as Record<string, unknown>;
            if (
              !parsed ||
              typeof parsed !== 'object' ||
              !Array.isArray(parsed.books) ||
              typeof parsed.goals !== 'object'
            ) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Nieprawidłowy format biblioteki.' }));
              return;
            }

            await fs.mkdir(dataDir, { recursive: true });
            await fs.writeFile(filePath, JSON.stringify(parsed), 'utf8');
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true, updatedAt: parsed.updatedAt ?? Date.now() }));
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Nie udało się zapisać danych.' }));
          }
          return;
        }

        res.statusCode = 405;
        res.end(JSON.stringify({ error: 'Metoda niedozwolona.' }));
      });
    },
  };
}
