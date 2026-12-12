// Lets Node run the web app's data layer as it is, against an in-memory Postgres:
// sends the database modules to test-db.mts, stubs "server-only", resolves the "@/" alias and
// adds ".ts" to the web app's extensionless imports.
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WEB = path.resolve(HERE, '../../web');
const testDb = pathToFileURL(path.join(HERE, 'test-db.mts')).href;
const empty = pathToFileURL(path.join(HERE, 'empty.mjs')).href;
const webPackage = pathToFileURL(path.join(WEB, 'package.json')).href;
const webPrefix = pathToFileURL(WEB).href.toLowerCase() + '/';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL ?? '';
    const fromWeb = parent.toLowerCase().startsWith(webPrefix);
    if (specifier === 'server-only') return { url: empty, shortCircuit: true };
    if (fromWeb && (specifier === './index' || specifier === './transaction' || specifier === '@/lib/db')) {
      return { url: testDb, shortCircuit: true };
    }
    let target = null;
    if (specifier.startsWith('@/')) target = path.join(WEB, specifier.slice(2));
    else if (fromWeb && specifier.startsWith('.')) target = path.resolve(path.dirname(fileURLToPath(parent)), specifier);
    if (target) {
      for (const candidate of [target, target + '.ts', path.join(target, 'index.ts')]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    // Packages only the web app depends on (drizzle-orm) are found from the web app.
    if (!fromWeb && !specifier.startsWith('.') && !specifier.startsWith('file:') && !specifier.startsWith('node:')) {
      try {
        return nextResolve(specifier, context);
      } catch {
        return nextResolve(specifier, { ...context, parentURL: webPackage });
      }
    }
    return nextResolve(specifier, context);
  },
});
