import { expect, test } from 'bun:test';

import { app } from '../src/app';

const spec: any = await (await app.handle(new Request('http://localhost/docs/json'))).json();
const operations = Object.entries(spec.paths as Record<string, Record<string, any>>).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, operation]) => ({ name: `${method.toUpperCase()} ${path}`, operation }))
);

test('the documentation covers every API', () => {
  const apis = app.routes.filter((route) => route.path.startsWith('/api/'));
  expect(operations.filter((o) => o.name.includes(' /api/'))).toHaveLength(apis.length);
});

test('every API has a title and belongs to a group', () => {
  const unnamed = operations.filter((o) => o.name.includes(' /api/') && !(o.operation.summary && o.operation.tags?.length === 1));
  expect(unnamed.map((o) => o.name)).toEqual([]);
});

test('every accepted field is explained', () => {
  const unexplained: string[] = [];
  for (const { name, operation } of operations) {
    for (const { schema } of Object.values(operation.requestBody?.content ?? {}) as { schema: any }[]) {
      // An optional body is described as "one of these".
      const object = schema.properties ? schema : schema.anyOf?.find((option: any) => option.properties);
      if (!object) unexplained.push(`${name}: no fields`);
      for (const [field, about] of Object.entries((object?.properties ?? {}) as Record<string, any>)) {
        if (!about.description) unexplained.push(`${name}: ${field}`);
      }
    }
  }
  expect(unexplained).toEqual([]);
});
