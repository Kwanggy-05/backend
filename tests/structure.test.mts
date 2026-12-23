// Keeps every module in the shape described in docs/restructure-plan.md:
// routes -> service -> repository -> database.
import { Glob } from 'bun';
import { expect, test } from 'bun:test';

const files = await Promise.all(
  [...new Glob('src/modules/**/*.ts').scanSync('.')].sort().map(async (path) => {
    const code = (await Bun.file(path).text()).replace(/^\s*(\/\/|\/?\*).*$/gm, '');
    const imports = [...code.matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
    return { path: path.replaceAll('\\', '/'), code, imports };
  })
);
// Larger modules have several of a kind, such as parts.repository.ts.
const named = (name: string) => files.filter((f) => new RegExp(`[/.]${name}\\.ts$`).test(f.path));
const SQL = /\b(SELECT\s|INSERT INTO|UPDATE \w+\s+SET|DELETE FROM)/;

/** Files breaking a rule; naming them makes the failure readable. */
const breaking = (list: typeof files, rule: (f: (typeof files)[number]) => boolean) =>
  list.filter(rule).map((f) => f.path);

test('there are modules to check', () => {
  expect(named('routes').length).toBeGreaterThan(0);
});

test('SQL lives only in repositories', () => {
  expect(breaking(files, (f) => SQL.test(f.code) && !f.path.endsWith('repository.ts'))).toEqual([]);
});

test('routes only talk to services', () => {
  expect(breaking(named('routes'), (f) => f.imports.some((i) => /repository|db\/client/.test(i)))).toEqual([]);
});

test('only routes know about HTTP', () => {
  expect(breaking(files, (f) => f.imports.includes('elysia') && !f.path.endsWith('routes.ts'))).toEqual([]);
});

test('repositories do not make decisions for the user', () => {
  expect(breaking(named('repository'), (f) => /AppError|requireRole/.test(f.code))).toEqual([]);
});

test('stock changes in one place only', () => {
  const writers = breaking(files, (f) => /UPDATE spare_parts|INSERT INTO stock_movements/.test(f.code));
  expect(writers).toEqual(['src/modules/inventory/parts.repository.ts']);
});

test('read handlers are async, or their errors would escape', () => {
  expect(breaking(named('routes'), (f) => /\.get\([^,]+,\s*\(/.test(f.code))).toEqual([]);
});
