/// <reference types="astro/client" />

declare module 'cloudflare:workers' {
  export const env: { DB?: D1Database; [k: string]: unknown };
}
declare module '*.sql?raw' {
  const sql: string;
  export default sql;
}
