import {DatabaseSync} from "node:sqlite"
import {resolve,dirname,join} from "node:path"
import {fileURLToPath} from "node:url"
import {createWriteStream} from "node:fs"
import {mkdtemp,rename,rm,stat} from "node:fs/promises"
import {createGzip} from "node:zlib"
import {pipeline} from "node:stream/promises"
import {outside} from "../scripts/build.mjs"

// Exporte un instantané cohérent, sans copier le fichier SQLite ni ses journaux.
// L'archive est créée hors du dépôt, sur le même volume que la destination.
export async function exportPublic(input,output){
 if(!input||!output?.endsWith(".jsonl.gz")) throw Error("Usage : node live/export.mjs base-publique.db sortie.jsonl.gz")
 const source=await outside(input), dest=await outside(output,true)
 if(source.toLowerCase()===dest.toLowerCase())throw Error("Destination identique à la base")
 const db=new DatabaseSync(source,{readOnly:true})
 const counts={people:0,links:0,labels:0}
 let dir
 try{
  dir=await mkdtemp(join(dirname(dest),".lignees-"))
  const file=join(dir,"public.jsonl.gz")
  db.exec("PRAGMA busy_timeout=1000; BEGIN")
  await pipeline(records(db,counts),createGzip(),createWriteStream(file,{flags:"wx",mode:0o600}))
  db.exec("ROLLBACK")
  if(!counts.people)throw Error("Aucun profil exportable")
  const {size}=await stat(file)
  await rename(file,dest)
  return {...counts,bytes:size}
 }finally{
  db.close()
  if(dir)await rm(dir,{recursive:true})
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await exportPublic(...process.argv.slice(2))))
