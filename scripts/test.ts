// Runs every test against a throwaway PostgreSQL server, never the database in .env.
//
//   bun run test                 all tests, plus a check that every API was exercised
//   bun run test tickets         only the API test files whose name contains "tickets"
//
// Each file in tests/api gets its own copy of the seeded database, so files can run
// at the same time and never see each other's data.
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';

const bin = process.env.PG_BIN ?? 'C:/Program Files/PostgreSQL/19/bin';
const port = '55432';
const template = 'servicedc_test';
const root = resolve(import.meta.dir, '..');
const work = mkdtempSync(join(tmpdir(), 'servicedc-test-'));
const data = join(work, 'data');
const hits = join(work, 'hits');
const [filter, ...bunArgs] = process.argv.slice(2);

function pg(tool: string, args: string[]) {
  // Ignored output: on Windows the server would otherwise keep our pipes open.
  const quiet = tool === 'pg_ctl' || tool === 'initdb';
  const res = Bun.spawnSync([join(bin, tool), ...args], {
    stdin: 'ignore',
    stdout: 'ignore',
    stderr: quiet ? 'ignore' : 'inherit',
  });
  if (res.exitCode !== 0) throw new Error(`${tool} failed (exit ${res.exitCode})`);
}

async function runTests(name: string, files: string[], extraEnv: Record<string, string> = {}) {
  const db = `${template}_${name}`;
  const proc = Bun.spawn([process.execPath, 'test', ...files, ...bunArgs], {
    cwd: root,
    env: {
      ...process.env,
      // Bun also loads .env, so every connection setting must be given here to win over it.
      DATABASE_URL: `postgresql://postgres@127.0.0.1:${port}/${db}`,
      DB_HOST: '127.0.0.1',
      DB_PORT: port,
      DB_NAME: db,
      DB_USER: 'postgres',
      DB_PASSWORD: 'unused',
      TEST_HITS_DIR: hits,
      ...extraEnv,
    },
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const summary = err.match(/^\s*\d+ (pass|fail)$/gm)?.map((s) => s.trim()).join(', ') ?? 'no result';
  console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name}: ${summary}`);
  if (code !== 0) console.log(out + err);
  return code === 0;
}

function reportUntestedApis() {
  const read = (suffix: string) =>
    new Set(
      readdirSync(hits)
        .filter((f) => f.endsWith(suffix))
        .flatMap((f) => JSON.parse(readFileSync(join(hits, f), 'utf8')) as string[])
    );
  const all = read('.routes.json');
  const succeeded = read('.hits.json');
  const missing = [...all].filter((route) => !succeeded.has(route)).sort();
  console.log(`\nAPIs with a successful call in the tests: ${all.size - missing.length}/${all.size}`);
  for (const route of missing) console.log(`  not covered: ${route}`);
  return missing.length === 0;
}

let ok = false;
let started = false;
try {
  mkdirSync(hits);
  pg('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--no-locale', '-N']);
  pg('pg_ctl', [
    '-D', data, '-l', join(work, 'log'), '-w', '-t', '30',
    '-o', `-p ${port} -c listen_addresses=127.0.0.1 -c fsync=off`, 'start',
  ]);
  started = true;
  const conn = ['-h', '127.0.0.1', '-p', port, '-U', 'postgres'];
  pg('createdb', [...conn, template]);
  // The same command a new developer uses, so every test run also proves that it works.
  const setup = Bun.spawnSync([process.execPath, 'scripts/setup-db.ts'], {
    cwd: root,
    env: {
      ...process.env,
      DATABASE_URL: `postgresql://postgres@127.0.0.1:${port}/${template}`,
      UPLOAD_DIR: join(work, 'uploads', 'setup'),
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  if (setup.exitCode !== 0) throw new Error('scripts/setup-db.ts failed');

  const apiFiles = readdirSync(join(root, 'tests/api')).filter(
    (f) => f.endsWith('.test.ts') && (!filter || f.includes(filter))
  );
  if (filter && apiFiles.length === 0) throw new Error(`No test file in tests/api matches "${filter}"`);

  const names = [...(filter ? [] : ['unit']), ...apiFiles.map((f) => f.replace('.test.ts', ''))];
  for (const name of names) pg('createdb', [...conn, '-T', template, `${template}_${name.replaceAll('-', '_')}`]);

  const results = await Promise.all(
    names.map((name) =>
      name === 'unit'
        ? runTests(name, readdirSync(join(root, 'tests')).filter((f) => f.endsWith('.test.mts')).map((f) => `./tests/${f}`))
        : runTests(name.replaceAll('-', '_'), [`./tests/api/${name}.test.ts`], {
            UPLOAD_DIR: join(work, 'uploads', name),
          })
    )
  );
  ok = results.every(Boolean);
  if (!filter && !reportUntestedApis()) ok = false;
} finally {
  if (started) pg('pg_ctl', ['-D', data, '-m', 'immediate', '-w', '-t', '20', 'stop']);
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(ok ? 0 : 1);
