/**
 * On-device follow-up history. Photos live in the app's private documents
 * folder, metadata in SQLite. Nothing here is ever sent to the server.
 */
import { Directory, File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Analysis, ResultKey } from './api';

export type FootSide = 'left' | 'right';

export type Check = {
  id: number;
  createdAt: number; // ms since epoch
  result: ResultKey;
  label: string;
  probability: number;
  photo: string; // file name inside the photos folder, not a full path (iOS paths change on update)
  side: FootSide | null;
  note: string | null;
};

type Row = {
  id: number;
  created_at: number;
  result: ResultKey;
  label: string;
  probability: number;
  photo: string;
  side: FootSide | null;
  note: string | null;
};

const SCHEMA_VERSION = 1;

function photosDir(): Directory {
  return new Directory(Paths.document, 'checks');
}

export function photoUri(check: Pick<Check, 'photo'>): string {
  return new File(photosDir(), check.photo).uri;
}

export async function initHistory(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL;');
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (version === null) throw new Error('Could not read the database schema version');
  if (version.user_version > SCHEMA_VERSION) throw new Error('Database schema is newer than this app supports');
  if (version.user_version === SCHEMA_VERSION) return;

  await db.withTransactionAsync(async () => {
    if (version.user_version < 1) {
      await db.execAsync(`
        CREATE TABLE checks (
          id INTEGER PRIMARY KEY NOT NULL,
          created_at INTEGER NOT NULL,
          result TEXT NOT NULL,
          label TEXT NOT NULL,
          probability REAL NOT NULL,
          photo TEXT NOT NULL,
          side TEXT,
          note TEXT
        );
        CREATE INDEX checks_created_at ON checks (created_at DESC);
      `);
    }
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

function fromRow(r: Row): Check {
  return {
    id: r.id,
    createdAt: r.created_at,
    result: r.result,
    label: r.label,
    probability: r.probability,
    photo: r.photo,
    side: r.side,
    note: r.note,
  };
}

/** Copy the temporary photo into private storage and record the check. */
export async function saveCheck(
  db: SQLiteDatabase,
  input: { tempUri: string; analysis: Analysis; side: FootSide | null; note: string },
): Promise<number> {
  const dir = photosDir();
  dir.create({ idempotent: true, intermediates: true });
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const target = new File(dir, name);
  await new File(input.tempUri).copy(target);
  try {
    const res = await db.runAsync(
      'INSERT INTO checks (created_at, result, label, probability, photo, side, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
      Date.now(),
      input.analysis.result,
      input.analysis.label,
      input.analysis.probability,
      name,
      input.side,
      input.note.trim() || null,
    );
    return res.lastInsertRowId;
  } catch (e) {
    target.delete();
    throw e;
  }
}

export async function listChecks(db: SQLiteDatabase): Promise<Check[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM checks ORDER BY created_at DESC');
  return rows.map(fromRow);
}

export async function latestCheck(db: SQLiteDatabase): Promise<Check | null> {
  const row = await db.getFirstAsync<Row>('SELECT * FROM checks ORDER BY created_at DESC LIMIT 1');
  return row ? fromRow(row) : null;
}

export async function getCheck(db: SQLiteDatabase, id: number): Promise<Check | null> {
  const row = await db.getFirstAsync<Row>('SELECT * FROM checks WHERE id = ?', id);
  return row ? fromRow(row) : null;
}

export async function deleteCheck(db: SQLiteDatabase, check: Check) {
  await db.runAsync('DELETE FROM checks WHERE id = ?', check.id);
  const f = new File(photosDir(), check.photo);
  if (f.exists) f.delete();
}

/** Remove every saved check and photo from the phone. */
export async function deleteAllChecks(db: SQLiteDatabase) {
  await db.runAsync('DELETE FROM checks');
  const dir = photosDir();
  if (dir.exists) dir.delete();
}

const dateFormat = new Intl.DateTimeFormat('ar-u-ca-gregory', { dateStyle: 'medium', timeStyle: 'short' });

export function formatDate(ms: number): string {
  return dateFormat.format(new Date(ms));
}
