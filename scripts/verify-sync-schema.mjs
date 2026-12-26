/**
 * Pre-build sync schema lockstep verifier.
 * Ensures services/sync/tableRegistry.ts, services/database.ts, and
 * supabase/migrations/001_gastos_schema.sql agree on every table, column, FK, and DAG layer.
 *
 * Run: npm run verify:sync
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.cwd());
const ts = require(path.join(ROOT, 'node_modules', 'typescript'));

const regSrc = fs.readFileSync(path.join(ROOT, 'services', 'sync', 'tableRegistry.ts'), 'utf8');
const dbSrc = fs.readFileSync(path.join(ROOT, 'services', 'database.ts'), 'utf8');
const pgSql = fs.readFileSync(path.join(ROOT, 'supabase', 'migrations', '001_gastos_schema.sql'), 'utf8');

const js = ts.transpileModule(regSrc, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
new Function('exports', 'module', 'require', js)(mod.exports, mod, require);
const { TABLE_REGISTRY, TABLE_SPEC_MAP, LOCAL_ONLY_TABLES } = mod.exports;

const errors = [];
const warnings = [];

// 1. Parse Postgres CREATE TABLE columns from 001_gastos_schema.sql
const pgTables = new Map();
for (const m of pgSql.matchAll(/CREATE TABLE IF NOT EXISTS\s+public\."([^"]+)"\s*\(([\s\S]*?)\);/g)) {
  const tableName = m[1];
  const body = m[2];
  const cols = new Set();
  for (const line of body.split('\n')) {
    const cm = line.trim().match(/^"([^"]+)"\s+/);
    if (cm) cols.add(cm[1]);
    const raw = line.trim().match(/^([a-z_][a-z0-9_]*)\s+(UUID|BIGINT|INTEGER|TEXT|DOUBLE PRECISION)/i);
    if (raw) cols.add(raw[1]);
  }
  pgTables.set(tableName, cols);
}

// 2. Parse SQLite CREATE TABLE + ALTER TABLE ADD COLUMN names from database.ts
const sqliteTables = new Map();
for (const m of dbSrc.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-zA-Z0-9_]+)\s*\(([\s\S]*?)\);/g)) {
  const tableName = m[1];
  const cols = new Set();
  for (const rawPart of m[2].split(',')) {
    const p = rawPart.trim();
    if (!p || /^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)\b/i.test(p)) continue;
    const cm = p.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s+/);
    if (cm) cols.add(cm[1]);
  }
  sqliteTables.set(tableName, cols);
}
for (const m of dbSrc.matchAll(/ALTER TABLE\s+([a-zA-Z0-9_]+)\s+ADD COLUMN\s+([a-zA-Z0-9_]+)\s+/gi)) {
  const set = sqliteTables.get(m[1]) || new Set();
  set.add(m[2]);
  sqliteTables.set(m[1], set);
}
for (const m of dbSrc.matchAll(/safeAddColumn\(\s*['"]([a-zA-Z0-9_]+)['"]\s*,\s*['"]([a-zA-Z0-9_]+)['"]/g)) {
  const set = sqliteTables.get(m[1]) || new Set();
  set.add(m[2]);
  sqliteTables.set(m[1], set);
}

// 3. Validate DAG layer ordering & schema parity across all registered tables
for (const spec of TABLE_REGISTRY) {
  const pgCols = pgTables.get(spec.name);
  if (!pgCols) {
    errors.push(`[PG] Missing table "${spec.name}" in 001_gastos_schema.sql`);
  } else {
    for (const col of Object.keys(spec.columns)) {
      if (!pgCols.has(col)) errors.push(`[PG] Missing column "${spec.name}.${col}"`);
    }
    for (const fk of spec.foreignKeys || []) {
      if (!pgCols.has(fk.remoteCol)) errors.push(`[PG] Missing FK column "${spec.name}.${fk.remoteCol}"`);
    }
    for (const pfk of spec.polymorphicFks || []) {
      if (!pgCols.has(pfk.remoteIdCol)) errors.push(`[PG] Missing polymorphic FK "${spec.name}.${pfk.remoteIdCol}"`);
    }
    for (const jarr of spec.jsonIdArrayCols || []) {
      if (!pgCols.has(jarr.remoteCol)) errors.push(`[PG] Missing JSON ID array col "${spec.name}.${jarr.remoteCol}"`);
    }
  }

  if (!spec.isVirtualSettings) {
    const sqCols = sqliteTables.get(spec.name);
    if (!sqCols) {
      errors.push(`[SQLite] Missing table "${spec.name}" in services/database.ts`);
    } else {
      for (const col of Object.keys(spec.columns)) {
        if (!sqCols.has(col)) errors.push(`[SQLite] Missing column "${spec.name}.${col}"`);
      }
      for (const fk of spec.foreignKeys || []) {
        if (!sqCols.has(fk.localCol)) errors.push(`[SQLite] Missing FK column "${spec.name}.${fk.localCol}"`);
      }
      for (const pfk of spec.polymorphicFks || []) {
        if (!sqCols.has(pfk.localIdCol)) errors.push(`[SQLite] Missing polymorphic FK "${spec.name}.${pfk.localIdCol}"`);
      }
      for (const jarr of spec.jsonIdArrayCols || []) {
        if (!sqCols.has(jarr.localCol)) errors.push(`[SQLite] Missing JSON ID array col "${spec.name}.${jarr.localCol}"`);
      }
    }
  }

  // DAG ordering check
  const selfIdx = TABLE_REGISTRY.indexOf(spec);
  for (const fk of spec.foreignKeys || []) {
    const ref = TABLE_SPEC_MAP[fk.refTable];
    if (!ref) {
      errors.push(`[DAG] Unknown ref table "${fk.refTable}" from "${spec.name}.${fk.localCol}"`);
      continue;
    }
    if (ref.layer > spec.layer && !fk.pass2) {
      errors.push(`[DAG] Layer violation: ${spec.name} (L${spec.layer}) -> ${fk.refTable} (L${ref.layer}) without pass2`);
    }
    if (ref.layer === spec.layer && !fk.pass2 && TABLE_REGISTRY.indexOf(ref) > selfIdx) {
      errors.push(`[DAG] Same-layer order violation: ${spec.name} listed before ${fk.refTable}`);
    }
  }
  for (const pfk of spec.polymorphicFks || []) {
    for (const [k, refName] of Object.entries(pfk.map)) {
      const ref = TABLE_SPEC_MAP[refName];
      if (!ref || ref.layer >= spec.layer) {
        errors.push(`[DAG] Polymorphic FK violation: ${spec.name} (L${spec.layer}) [${k}] -> ${refName} (L${ref?.layer})`);
      }
    }
  }
}

// 4. Warn if a SQLite table exists in database.ts but isn't registered or local-only
const registeredNames = new Set(TABLE_REGISTRY.map((t) => t.name));
const localOnly = new Set(LOCAL_ONLY_TABLES);
for (const sqName of sqliteTables.keys()) {
  if (!registeredNames.has(sqName) && !localOnly.has(sqName)) {
    warnings.push(`[Unregistered] SQLite table "${sqName}" is not in TABLE_REGISTRY or LOCAL_ONLY_TABLES`);
  }
}

console.log(`Checked ${TABLE_REGISTRY.length} registered tables (${pgTables.size} PG tables, ${sqliteTables.size} SQLite tables).`);
if (warnings.length) {
  console.warn('Warnings:\n' + warnings.map((w) => `  - ${w}`).join('\n'));
}
if (errors.length) {
  console.error('Errors:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}
console.log('✓ Sync schema lockstep check passed with 0 errors.');
