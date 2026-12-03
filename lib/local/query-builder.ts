/**
 * Minimal Supabase-style query builder used in local mode, so the app code
 * (`sb.from("x").select().eq().order().single()`) works unchanged.
 */
export type Row = Record<string, unknown>;

export interface LocalQuery {
  table: string;
  op: "select" | "insert" | "update" | "delete";
  values?: Row | Row[];
  filters: { col: string; val: unknown }[];
  order: { col: string; ascending: boolean; nullsFirst: boolean }[];
  single: boolean;
  returning: boolean;
  limit?: number;
}

export interface LocalResult {
  data: unknown;
  error: { message: string } | null;
}

export class LocalQueryBuilder implements PromiseLike<LocalResult> {
  private q: LocalQuery;
  constructor(table: string, private exec: (q: LocalQuery) => Promise<LocalResult>) {
    this.q = { table, op: "select", filters: [], order: [], single: false, returning: false };
  }
  select(_cols?: string) {
    if (this.q.op !== "select") this.q.returning = true;
    return this;
  }
  insert(values: Row | Row[]) {
    this.q.op = "insert";
    this.q.values = values;
    return this;
  }
  update(values: Row) {
    this.q.op = "update";
    this.q.values = values;
    return this;
  }
  delete() {
    this.q.op = "delete";
    return this;
  }
  eq(col: string, val: unknown) {
    this.q.filters.push({ col, val });
    return this;
  }
  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
    const ascending = opts?.ascending ?? true;
    this.q.order.push({ col, ascending, nullsFirst: opts?.nullsFirst ?? !ascending });
    return this;
  }
  limit(n: number) {
    this.q.limit = n;
    return this;
  }
  single() {
    this.q.single = true;
    if (this.q.op !== "select") this.q.returning = true;
    return this;
  }
  then<A = LocalResult, B = never>(
    onfulfilled?: ((v: LocalResult) => A | PromiseLike<A>) | null,
    onrejected?: ((r: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.exec(this.q).then(onfulfilled, onrejected);
  }
}
