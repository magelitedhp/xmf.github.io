import {writeFileSync} from 'node:fs'
import {loadData} from './zero-dam-data.mjs'
const {LOOT_PROFILES}=loadData('loot-config'),{generateLoot}=loadData('loot'),{itemDef}=loadData('config'),{value}=loadData('inventory')
const count=Number(process.argv.find(a=>a.startsWith('--count='))?.split('=')[1]??10000)
if(![10000,100000].includes(count))throw Error('--count must be 10000 or 100000')
const results=[]
for(const difficulty of ['easy','normal','hard'])for(const kind of Object.keys(LOOT_PROFILES)){
 let total=0,gold=0,red=0,skipped=0,items=0,rolls=0;const tiers=[0,0,0,0,0,0],rolled=[0,0,0,0,0,0],rare={}
 for(let n=0;n<count;n++){const result=generateLoot(kind,'simulation',n+104729,difficulty,1),g=result.grid;total+=value(g);skipped+=result.skipped;rolls+=result.rolled.length;result.rolled.forEach(t=>rolled[t]++);items+=g.items.length;let hasGold=false,hasRed=false;for(const i of g.items){const tier=itemDef(i.def).tier;tiers[tier]++;if(tier===4)hasGold=true;if(tier===5)hasRed=true;if(tier>=4)rare[i.def]=(rare[i.def]??0)+1}gold+=Number(hasGold);red+=Number(hasRed)}
 results.push({kind,name:LOOT_PROFILES[kind].name,difficulty,count,averageValue:Math.round(total/count),perItemRollPercent:rolled.map(n=>+(100*n/rolls).toFixed(3)),placedQualityPercent:tiers.map(n=>+(100*n/items).toFixed(3)),containerGoldPercent:+(100*gold/count).toFixed(3),containerRedPercent:+(100*red/count).toFixed(3),skippedForSpace:skipped,rare})
}
const report={notice:'项目原创配置；概率为单次物品抽取，非官方数据。落格失败计入 skippedForSpace，不重新抽品质。风险等级固定为 1。',seedStart:104729,results}
const output=process.argv.find(a=>a.startsWith('--out='))?.slice(6)
if(output)writeFileSync(output,JSON.stringify(report,null,2))
console.table(results.filter(r=>r.difficulty==='normal').map(r=>({container:r.name,average:r.averageValue,gold:r.containerGoldPercent+'%',red:r.containerRedPercent+'%',skipped:r.skippedForSpace})))
console.log('Completed',count*results.length,'seeded container simulations.',output??'')
