// Building blocks for describing what an API accepts. The descriptions become the API
// documentation at /docs, and values of the wrong kind are refused before any code runs.
//
// Every field is optional here on purpose: the services say what is missing in words that
// tell the user what to do, such as "กรุณาเลือกประเภทงาน".
import { t } from 'elysia';

/** Text or a number; the frontend sends some numbers as text. */
export const field = (description: string) =>
  t.Optional(t.Union([t.String(), t.Number(), t.Null()], { description }));

export const flag = (description: string) => t.Optional(t.Boolean({ description }));

export const group = <T extends Parameters<typeof t.Object>[0]>(description: string, fields: T) =>
  t.Optional(t.Object(fields, { description }));

export const list = <T extends Parameters<typeof t.Object>[0]>(description: string, fields: T) =>
  t.Optional(t.Array(t.Object(fields), { description }));

/** Any object, kept as it is. */
export const anything = (description: string) => t.Optional(t.Record(t.String(), t.Any(), { description }));

/** A JSON body. Leaving it out is the same as sending no fields. */
export const jsonBody = <T extends Parameters<typeof t.Object>[0]>(fields: T) =>
  t.MaybeEmpty(t.Object(fields));

/** Documents a form with files. Forms are read by hand, so this describes without checking. */
export const formBody = (texts: Record<string, string>, files: Record<string, string>) => ({
  content: {
    'multipart/form-data': {
      schema: {
        type: 'object' as const,
        properties: Object.fromEntries([
          ...Object.entries(texts).map(([name, description]) => [name, { type: 'string' as const, description }]),
          ...Object.entries(files).map(([name, description]) => [
            name,
            { type: 'array' as const, items: { type: 'string' as const, format: 'binary' }, description },
          ]),
        ]),
      },
    },
  },
});

/** The title of an API in the documentation, and its form if it takes one. */
export const doc = (summary: string, requestBody?: ReturnType<typeof formBody>) => ({
  detail: { summary, ...(requestBody && { requestBody }) },
});
