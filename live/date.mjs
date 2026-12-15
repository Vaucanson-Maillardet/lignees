export function consistentDate(values){
 const dates=values.filter(Boolean).sort((a,b)=>b.length-a.length)
 if (!dates.length) return null
 return dates.every(d=>dates[0]===d||dates[0].startsWith(d+'-'))?dates[0]:null
}
