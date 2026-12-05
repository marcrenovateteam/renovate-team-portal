import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { activeProjectList } from '@/db/schema';

export function getActiveProjects(db = getDb()): string[] | null {
  return db.select({ names: activeProjectList.names }).from(activeProjectList)
    .where(eq(activeProjectList.id, 1)).get()?.names ?? null;
}

export function parseProjectCsv(csv: string): string[] {
  const names = new Map<string, string>();
  const lines = csv.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  let hasHeader = false;

  for (const [index, source] of lines.entries()) {
    const line = source.trim();
    if (!line) continue;
    const cell = /^(?:"((?:[^"]|"")*)"|([^",]*))$/.exec(line);
    if (!cell) throw new Error(`Use one CSV column. Check line ${index + 1}.`);
    const value = (cell[1]?.replaceAll('""', '"') ?? cell[2]).trim();
    if (!hasHeader) {
      if (!/^last[ _]name$/i.test(value)) throw new Error('Use Last Name as the CSV column header.');
      hasHeader = true;
      continue;
    }
    if (!value || value.length > 150 || /[\u0000-\u001f\u007f]/.test(value)) {
      throw new Error(`Enter a project name of 1 to 150 characters on line ${index + 1}.`);
    }
    const key = value.toLocaleLowerCase('en-US');
    if (!names.has(key)) names.set(key, value);
  }

  if (!hasHeader) throw new Error('Use Last Name as the CSV column header.');
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'en-US'));
}
