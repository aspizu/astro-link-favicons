export function open() {
  let options = Options.unwrap()
  fs.mkdirSync(path.dirname(options.cacheDb), {recursive: true})
  let db = new DatabaseSync(options.cacheDb, {timeout: 5000})
  try {
    db.exec("PRAGMA journal_mode = WAL;")
    db.exec("PRAGMA synchronous = NORMAL;")
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

export function init(db: DatabaseSync) {
  db.exec("BEGIN IMMEDIATE;")
  let {user_version} = z
    .object({user_version: z.number()})
    .parse(db.prepare("PRAGMA user_version").get())
  if (user_version === 0) {
    db.exec(`
      CREATE TABLE favicons (
        hostname TEXT PRIMARY KEY,
        override_url TEXT DEFAULT NULL,
        filename TEXT DEFAULT NULL,
        data BLOB DEFAULT NULL,
        fetched_at TEXT NOT NULL
      ) STRICT;
    `)
    db.exec("PRAGMA user_version = 1;")
  }
  db.exec("COMMIT;")
}

export function getFilename(db: DatabaseSync, hostname: string) {
  return z
    .string()
    .nullable()
    .parse(
      db.prepare("SELECT filename FROM favicons WHERE hostname = ?").get(hostname)
        ?.filename ?? null,
    )
}

export function getIndex(db: DatabaseSync): [string, string][] {
  return z
    .object({hostname: z.string(), filename: z.string()})
    .array()
    .parse(
      db
        .prepare(`
          SELECT hostname, filename
          FROM favicons
          WHERE filename IS NOT NULL AND data IS NOT NULL
        `)
        .all(),
    )
    .map(({hostname, filename}) => [hostname, filename])
}

import * as fs from "node:fs"
import * as path from "node:path"
import {DatabaseSync} from "node:sqlite"

import {z} from "zod"

import Options from "./options"
