import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = process.cwd();
const SERVICES_DIR = path.join(REPO_ROOT, 'src', 'services');

function collectBackendRoutes() {
  const configUrls = fs.readFileSync(path.join(REPO_ROOT, 'backend', 'config', 'urls.py'), 'utf8');
  const includeRe = /path\("([^"]*)",\s*include\("([^"]+)"\)/g;
  const routes = new Set();

  const normalize = (raw) => {
    let p = raw.replace(/^\/+|\/+$/g, '');
    if (p.startsWith('api/')) p = p.slice(4);
    p = p.replace(/<[^>]+>/g, '{id}');
    return p ? `/${p}/` : '/';
  };

  for (const match of configUrls.matchAll(includeRe)) {
    const [, prefix, mod] = match;
    const fp = path.join(REPO_ROOT, 'backend', `${mod.replaceAll('.', '/')}.py`);
    if (!fs.existsSync(fp)) continue;
    const text = fs.readFileSync(fp, 'utf8');
    for (const patMatch of text.matchAll(/path\(\s*["']([^"']*)["']/g)) {
      const full = `${prefix.replace(/\/+$/, '')}/${patMatch[1].replace(/^\/+/, '')}`;
      routes.add(normalize(full));
    }
  }
  return routes;
}

test('all frontend API service paths include trailing slashes for Django compatibility', () => {
  const missingSlash = [];
  const callRe = /(?:apiClient\.(?:get|post|put|patch|delete)\(\s*|fetch\(\s*)[`'"]([^`'"]+)[`'"]/g;

  for (const entry of fs.readdirSync(SERVICES_DIR).sort()) {
    if (!entry.endsWith('.js') || entry.endsWith('.test.js')) continue;
    const text = fs.readFileSync(path.join(SERVICES_DIR, entry), 'utf8');
    for (const match of text.matchAll(callRe)) {
      const raw = match[1];
      if (!raw.startsWith('/')) continue;
      const clean = raw.split('?')[0];
      if (!clean.endsWith('/')) {
        missingSlash.push(`${entry}: ${raw}`);
      }
    }
  }

  assert.deepEqual(
    missingSlash,
    [],
    `Found frontend API calls missing trailing slash (blocked by Django api_not_found catch-all):\n${missingSlash.join('\n')}`
  );
});

test('all reported TeamFlow endpoints resolve to registered Django URL patterns', () => {
  const routes = collectBackendRoutes();
  const required = [
    '/teams/memberships/',
    '/chat/conversations/{id}/threads/',
    '/chat/messages/{id}/pin/',
    '/projects/milestones/',
    '/task-templates/',
    '/task-templates/{id}/duplicate/',
    '/meeting-analytics/',
    '/meeting-minutes/',
    '/meeting-action-items/{id}/',
    '/meetings/{id}/attendance/export/',
    '/calendar/organization-events/',
    '/integrations/available/',
    '/integrations/',
    '/webhooks/{id}/rotate-secret/',
    '/ai/status/',
    '/ai/projects/{id}/insights/',
    '/ai/projects/{id}/analyze/',
    '/whiteboards/',
  ];

  const missing = required.filter((route) => !routes.has(route));
  assert.deepEqual(missing, [], `Missing backend Django routes: ${missing.join(', ')}`);
});
