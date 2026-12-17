import {DatabaseSync} from 'node:sqlite'
import {writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
const file=process.argv[2]
const db=new DatabaseSync(file,{readOnly:true})
const ids=db.prepare("select distinct target from uses join needs on needs.id=uses.target where geo=1").all().map(r=>r.target).filter(q=>/^Q\d+$/.test(q))
const out={}
while(ids.length){
const batch=ids.splice(0,65)
const query=`SELECT DISTINCT ?item ?parent ?region ?country ?address WHERE { VALUES ?item { ${batch.map(q=>'wd:'+q).join(' ')} }
OPTIONAL { ?item wdt:P131 ?parent . ?parent rdfs:label ?region FILTER(lang(?region)="fr") }
OPTIONAL { ?item wdt:P17 ?state . ?state rdfs:label ?country FILTER(lang(?country)="fr") }
OPTIONAL { ?item wdt:P6375 ?address FILTER(lang(?address) in ("fr","en")) } }`
const response=await fetch('https://query.wikidata.org/sparql?'+new URLSearchParams({query,format:'json'}),{headers:{'User-Agent':'Lignees/1.0 (https://github.com/Vaucanson-Maillardet/lignees)'},signal:AbortSignal.timeout(60000)})
if(!response.ok)throw Error(response.status)
for(const row of (await response.json()).results.bindings){
const id=row.item.value.split('/').pop()
if(!batch.includes(id))continue
const rec=out[id]??={}
for(const key of ['parent','region','country','address']){
const value=row[key]?.value?.trim()
if(!value)continue
if(!(key in rec))rec[key]=value
else if(rec[key]!==value)rec[key]=null
}}
writeFileSync(file+'.addresses.json',JSON.stringify(out))
console.log(Object.keys(out).length)
await wait(1700)
}
