import { EXTRA_LOOT } from './loot-catalog'
import { LOOT_PROFILES, type ContainerKind } from './loot-config'
export const ASSETS = `${import.meta.env.BASE_URL}games/zero-dam/assets/`
export const DURATION = 1200
export const SIZE = 240
export type WeaponId = 'ar' | 'smg' | 'sniper' | 'dmr' | 'shotgun' | 'pistol'
export type FireMode = '单发' | '连发' | '自动'
export const WEAPONS = {
  ar: { name: 'AR-416', type: '突击步枪', damage: 31, rpm: 680, range: 90, mag: 30, reload: 2.3, recoil: .026, spread: .018, ads: .22, ammo: '556', pen: 3, weight: 3.6, price: 1400, pellets: 1, modes: ['自动','连发','单发'] as FireMode[] },
  smg: { name: 'V-9', type: '冲锋枪', damage: 23, rpm: 900, range: 45, mag: 32, reload: 1.8, recoil: .017, spread: .022, ads: .16, ammo: '9mm', pen: 2, weight: 2.4, price: 850, pellets: 1, modes: ['自动','单发'] as FireMode[] },
  sniper: { name: 'SR-98', type: '狙击步枪', damage: 108, rpm: 45, range: 180, mag: 5, reload: 3.2, recoil: .075, spread: .038, ads: .42, ammo: '762', pen: 5, weight: 5.2, price: 2800, pellets: 1, modes: ['单发'] as FireMode[] },
  dmr: { name: 'DM-14', type: '精确射手步枪', damage: 57, rpm: 240, range: 130, mag: 20, reload: 2.7, recoil: .048, spread: .025, ads: .3, ammo: '762', pen: 4, weight: 4.1, price: 2100, pellets: 1, modes: ['单发'] as FireMode[] },
  shotgun: { name: 'SG-12', type: '霰弹枪', damage: 16, rpm: 100, range: 24, mag: 7, reload: 3.4, recoil: .085, spread: .07, ads: .25, ammo: '12g', pen: 1, weight: 3.3, price: 1100, pellets: 8, modes: ['单发'] as FireMode[] },
  pistol: { name: 'P-9', type: '手枪', damage: 33, rpm: 320, range: 40, mag: 15, reload: 1.5, recoil: .03, spread: .026, ads: .14, ammo: '9mm', pen: 2, weight: .9, price: 300, pellets: 1, modes: ['单发'] as FireMode[] },
} as const
export type ItemKind = 'loot' | 'ammo' | 'medical' | 'weapon' | 'attachment' | 'armor'
export interface ItemDef { id: string; name: string; tier: number; w: number; h: number; weight: number; value: number; stack: number; kind: ItemKind; icon: string; description: string }
const loot = (id:string,name:string,tier:number,w:number,h:number,weight:number,value:number,icon:string,description:string):ItemDef=>({id,name,tier,w,h,weight,value,stack:1,kind:'loot',icon,description})
export const ITEMS: ItemDef[] = [
  ...EXTRA_LOOT,
  loot('wire','铜线线轴',0,1,1,.3,90,'coil','维修电路的基础材料'),loot('tools','精密工具组',1,2,2,1.8,420,'case','工业维修工具'),
  loot('food','野战口粮',0,1,2,.5,130,'pack','密封补给'),loot('radio','加密电台',2,2,2,1.1,780,'radio','军营通讯设备'),
  loot('chip','控制芯片',3,1,1,.1,1200,'chip','水电控制组件'),loot('drive','加密硬盘',3,2,1,.4,1600,'drive','记录着坝区运行日志'),
  loot('lens','精密光学组',4,2,2,.8,3600,'lens','高精度观测设备'),loot('watch','纪念金表',4,1,1,.2,2800,'watch','水电工程纪念品'),
  loot('core','聚变实验核心',5,2,3,3.2,9800,'core','试验控制站中的稀有部件'),loot('battery','高密度电池',1,1,2,1.2,260,'battery','供电站的备用能源'),
  loot('files','工程蓝图',2,2,1,.3,650,'files','行政辖区档案'),loot('key','检修凭证',2,1,1,.05,350,'key','可用于坝体检修通道撤离'),
  ...['556','9mm','762','12g'].map((a,i):ItemDef=>({id:`ammo-${a}`,name:`${a} 弹药`,tier:1,w:1,h:1,weight:.016,value:[6,4,10,8][i],stack:60,kind:'ammo',icon:`ammo-${a}`,description:'按弹药口径匹配武器'})),
  ...[['med','急救包',320,'恢复 65 生命'],['bandage','止血绷带',70,'移除流血'],['pain','镇痛剂',100,'60 秒内减轻受伤减速'],['repair','护甲维修包',260,'修复 55 防弹衣耐久'],['grenade','破片手雷',220,'投掷后 3 秒爆炸，掩体阻挡伤害']].map(([id,name,value,description]):ItemDef=>({id:String(id),name:String(name),value:Number(value),description:String(description),tier:1,w:1,h:id==='med'||id==='repair'?2:1,weight:.35,stack:3,kind:'medical',icon:String(id)})),
  ...Object.entries(WEAPONS).map(([id,w]):ItemDef=>({id:`weapon-${id}`,name:w.name,tier:id==='sniper'?4:2,w:id==='pistol'?2:4,h:2,weight:w.weight,value:w.price,stack:1,kind:'weapon',icon:`weapon-${id}`,description:w.type})),
  ...[['optic','全息瞄具','提升开镜精度'],['grip','垂直握把','后坐力降低 20%'],['suppressor','消音器','减少枪声警戒范围'],['stock','稳定枪托','降低移动散布'],['mag','扩容弹匣','弹匣容量 +10']].map(([id,name,description]):ItemDef=>({id,name,description,tier:2,w:1,h:1,weight:.2,value:450,stack:1,kind:'attachment',icon:id})),
  {id:'vest',name:'三级防弹衣',tier:2,w:3,h:3,weight:4,value:950,stack:1,kind:'armor',icon:'vest',description:'装备后提供 100 耐久'},
  {id:'helmet',name:'三级头盔',tier:2,w:2,h:2,weight:1.2,value:450,stack:1,kind:'armor',icon:'helmet',description:'装备后提供 65 耐久'},
]
export const itemDef = (id:string) => { const d=ITEMS.find(i=>i.id===id); if(!d)throw new Error('未知物品'); return d }
export const QUALITY = ['普通','标准','精良','稀有','珍贵','绝密']
export const COLORS = ['#a7b2b1','#7fbd8c','#68a9d8','#ad83cd','#debc71','#df7973']
export const ZONES = [
  {id:'visitor',name:'游客中心',x:-58,z:78,w:28,d:22,risk:1},
  {id:'camp',name:'军营',x:-64,z:26,w:30,d:24,risk:2},
  {id:'cement',name:'水泥厂',x:-60,z:-36,w:34,d:30,risk:2},
  {id:'admin',name:'行政辖区',x:25,z:-34,w:34,d:28,risk:3},
  {id:'power',name:'变电站',x:65,z:30,w:26,d:24,risk:2},
  {id:'dam',name:'坝体控制室',x:20,z:-88,w:30,d:20,risk:3},
]
export const SPAWNS = [{x:-58,z:99},{x:-66,z:101},{x:-51,z:98}]
export const EXITS = [
  {id:'south',name:'南侧公路',x:-58,z:109,seconds:7,kind:'timed',label:'开局 30 秒后开放'},
  {id:'east',name:'东侧运输车',x:105,z:67,seconds:9,kind:'paid',label:'支付 600 资金'},
  {id:'gate',name:'检修通道',x:-85,z:-94,seconds:6,kind:'key',label:'携带检修凭证'},
  {id:'dam',name:'水闸升降机',x:58,z:-94,seconds:10,kind:'power',label:'恢复变电站供电'},
  {id:'west',name:'林间接应点',x:-107,z:5,seconds:8,kind:'random',label:'本局随机开放'},
]
export const POWER = {x:68,z:25}
const zoneKinds:ContainerKind[][]=[['medical','suitcase','pocket'],['ammo','weapon','aviation'],['tool','field','premium'],['small-safe','computer','large-safe'],['server','computer','tool'],['large-safe','special','small-safe']]
export const CONTAINERS = ZONES.flatMap((z,i)=>zoneKinds[i].map((kind,n)=>({id:z.id+'-'+n,name:LOOT_PROFILES[kind].name,x:z.x+(n===1?7:-7),z:z.z+(n===0?4:n===1?-5:-6),y:i===3&&n===2?3.6:0,tier:z.risk,kind}))).concat([{id:'start',name:'应急补给箱',x:-61,z:94,y:0,tier:1,kind:'field'},{id:'forest',name:'隐蔽货箱',x:-93,z:-50,y:0,tier:2,kind:'premium'}])
