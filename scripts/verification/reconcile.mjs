// Compare legacy manifest counts vs new DB counts supplied as JSON file NEW_COUNTS. Exit 1 on critical mismatch.
import fs from 'node:fs';
const legacy=JSON.parse(fs.readFileSync('migration-output/manifest.json','utf8'));
const fresh=JSON.parse(fs.readFileSync(process.env.NEW_COUNTS||'migration-output/new-counts.json','utf8'));
let bad=0; for(const k of Object.keys(legacy.counts)){const a=legacy.counts[k],b=fresh[k]??0;console.log(k,a,b,a===b?'OK':'MISMATCH');if(a!==b)bad++}
process.exit(bad?1:0);
