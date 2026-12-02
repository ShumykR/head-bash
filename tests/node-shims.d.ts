// The few Node APIs the tests use (the project has no @types/node).
declare module 'node:sqlite' {
  export class DatabaseSync {
    constructor(path: string);
    prepare(sql: string): { all(...args: unknown[]): unknown[]; run(...args: unknown[]): unknown };
  }
}
declare module 'node:zlib' {
  export function gzipSync(data: Uint8Array | string): Uint8Array;
}
