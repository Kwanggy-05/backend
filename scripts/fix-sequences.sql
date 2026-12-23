-- Navicat dumps set the counters of unused duplicate sequences.
-- Move the counters the tables really use past the imported ids.
DO $$
DECLARE r record; m bigint;
BEGIN
  FOR r IN
    SELECT c.relname AS t, pg_get_serial_sequence(quote_ident(c.relname), 'id') AS s
    FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'id'
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
  LOOP
    CONTINUE WHEN r.s IS NULL;
    EXECUTE format('SELECT max(id) FROM %I', r.t) INTO m;
    IF m IS NOT NULL THEN PERFORM setval(r.s::regclass, m); END IF;
  END LOOP;
END $$;
