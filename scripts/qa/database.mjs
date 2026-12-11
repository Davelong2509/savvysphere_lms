import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { Client } from "pg";

export function localDatabaseUrl() {
  const connectionString=process.env.LMS_QA_DB_URL;
  if (!connectionString) throw new Error("LMS_QA_DB_URL must point to the dedicated local lms_verify database");
  const url=new URL(connectionString);
  assert.equal(url.protocol,"postgresql:");
  assert.equal(url.hostname,"127.0.0.1");
  assert.equal(url.pathname,"/lms_verify");
  assert.equal(url.search,"");
  assert.equal(url.hash,"");
  return connectionString;
}

async function verify() {
  const db=new Client({ connectionString:localDatabaseUrl() });
  await db.connect();
  try {
    if (!process.argv.includes("--existing")) {
      const result=await db.query("select to_regnamespace('auth') is null and to_regnamespace('storage') is null and to_regclass('public.courses') is null as empty");
      assert.equal(result.rows[0].empty,true,"Refusing to bootstrap a database that already has application schemas");
      const migrations=(await readdir("supabase/migrations")).filter(file=>file.endsWith(".sql")).sort();
      for (const file of ["scripts/qa/bootstrap.sql",...migrations.map(name=>`supabase/migrations/${name}`)]) {
        await db.query(await readFile(file,"utf8"));
      }
      await db.query("SET lms.enable_development_seed='on'");
      const seed=await readFile("supabase/seed.sql","utf8");
      await db.query(seed);
      await db.query(seed);
    }
    const files=(await readdir("supabase/tests")).filter(file=>file.endsWith(".sql")).sort();
    let passed=0;
    for (const file of files) {
      const result=await db.query(await readFile(`supabase/tests/${file}`,"utf8"));
      const messages=(Array.isArray(result) ? result : [result]).flatMap(entry=>entry.rows).flatMap(Object.values);
      const cases=messages.filter(value=>typeof value==="string" && /^ok /.test(value));
      assert(cases.length>0 && !messages.some(value=>typeof value==="string" && /^not ok /.test(value)),file);
      passed+=cases.length;
      console.log(`${file}: ${cases.length} checks passed`);
    }
    console.log(`${passed} PostgreSQL checks passed`);
  } finally { await db.end(); }
}
if (process.argv[1]?.endsWith("/database.mjs")) {
  verify().catch(error=>{ console.error(error.message); process.exitCode=1; });
}
