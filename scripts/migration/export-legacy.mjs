// Dry-run by default. Reads legacy export JSON (array of {path,body_b64}) from LEGACY_EXPORT, writes manifest+counts. No writes to any DB.
import fs from 'node:fs';import crypto from 'node:crypto';
const file=process.env.LEGACY_EXPORT; if(!file){console.error('Set LEGACY_EXPORT to exported letters_store JSON');process.exit(2)}
const rows=JSON.parse(fs.readFileSync(file,'utf8')); const counts={};
for(const r of rows){const k=r.path.split('/')[0];counts[k]=(counts[k]||0)+1}
const manifest={exportedAt:new Date().toISOString(),total:rows.length,counts,sha256:crypto.createHash('sha256').update(JSON.stringify(rows.map(r=>r.path).sort())).digest('hex')};
fs.mkdirSync('migration-output',{recursive:true});fs.writeFileSync('migration-output/manifest.json',JSON.stringify(manifest,null,2));console.log(manifest);
