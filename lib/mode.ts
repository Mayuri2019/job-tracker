/** "local" = JSON-file database + local accounts (great for local use). Anything else = Supabase. */
export const LOCAL_MODE = process.env.NEXT_PUBLIC_DATA_MODE === "local";
export const SESSION_COOKIE = "jt_session";
