import { sql, type RawBuilder } from "kysely";

/**
 * A subquery of the texts that are UUIDs, cast to `uuid` (`pg_input_is_valid`, Postgres 16 and later), for
 * `where("id", "in", uuidList(ids))`: an id from a request that isn't one finds nothing instead of failing the
 * query as a type error.
 *
 * @example
 * const rows = await database.selectFrom("upload").selectAll().where("id", "in", uuidList([uploadId])).execute();
 */
export function uuidList(texts: readonly string[]): RawBuilder<string> {
  return sql<string>`(select text::uuid from unnest(${[...texts]}::text[]) as list (text) where pg_input_is_valid(text, 'uuid'))`;
}
