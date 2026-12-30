// Idempotent import skeleton. Requires SUPABASE_URL + SUPABASE_SECRET_KEY (server only) and --apply flag; default dry-run prints plan. Never deletes.
import fs from 'node:fs';
const apply=process.argv.includes('--apply');
if(apply && !(process.env.SUPABASE_URL&&process.env.SUPABASE_SECRET_KEY)){console.error('Missing server env');process.exit(2)}
console.log(apply?'APPLY mode: implement per docs/MIGRATION_PLAN.md mapping, upsert by legacy_id':'DRY RUN: no writes. Pass --apply only after backup+reconciliation plan approved.');
