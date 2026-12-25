const fail=(status,message)=>{throw Object.assign(Error(message),{status})};

const MAX_DISPLAY_MEDALS=3;

export function createCosmetics({db,tx,now,verify,audit,getBoundOc,getTitles,getIdentity}){
 db.exec(`CREATE TABLE IF NOT EXISTS winter_resident_cosmetics(
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  avatar_frame_id TEXT,
  medal_id TEXT,
  medal_ids_json TEXT NOT NULL DEFAULT '[]',
  avatar_source TEXT NOT NULL DEFAULT 'default',
  equipped_title_product_id TEXT,
  updated_at TEXT NOT NULL
 );`);
 const cols=db.prepare('PRAGMA table_info(winter_resident_cosmetics)').all().map(c=>c.name);
 if(!cols.includes('medal_ids_json'))db.exec("ALTER TABLE winter_resident_cosmetics ADD COLUMN medal_ids_json TEXT NOT NULL DEFAULT '[]'");
 if(!cols.includes('avatar_source'))db.exec("ALTER TABLE winter_resident_cosmetics ADD COLUMN avatar_source TEXT NOT NULL DEFAULT 'default'");
 if(!cols.includes('equipped_title_product_id'))db.exec("ALTER TABLE winter_resident_cosmetics ADD COLUMN equipped_title_product_id TEXT");

 const VALID_KINDS=['souvenir','badge','medal','avatar_frame','title','coins','jiubi','makeup_checkin'];
 function publishedMap(){
  const map=new Map();
  for(const r of db.prepare('SELECT id,published FROM winter_products WHERE published IS NOT NULL').all()){
   const p=JSON.parse(r.published);
   map.set(r.id,{
    productId:r.id,
    name:p.name,
    description:p.description||'',
    series:p.series||'',
    rarity:p.rarity||'N',
    kind:VALID_KINDS.includes(p.kind)?p.kind:'souvenir',
    grantAmount:Number(p.grantAmount||1),
    image:p.assets?.front||p.assets?.thumb||null,
    thumb:p.assets?.thumb||p.assets?.front||null,
    assets:p.assets||{}
   });
  }
  return map;
 }

 function parseMedalIds(eqRow){
  if(!eqRow)return [];
  let list=[];
  if(eqRow.medal_ids_json){
   try{const parsed=JSON.parse(eqRow.medal_ids_json);if(Array.isArray(parsed))list=parsed.map(x=>String(x||'').trim()).filter(Boolean)}catch{}
  }
  if(!list.length&&eqRow.medal_id)list=[String(eqRow.medal_id).trim()];
  const seen=new Set(),out=[];
  for(const id of list){if(!seen.has(id)&&out.length<MAX_DISPLAY_MEDALS){seen.add(id);out.push(id)}}
  return out;
 }

 function readForUser(userId,{includeIdentity=true}={}){
  const catalog=publishedMap();
  const invRows=db.prepare('SELECT product_id AS productId,quantity,first_at AS firstAt FROM winter_inventory WHERE user_id=? AND quantity>0 ORDER BY first_at DESC,product_id ASC').all(userId);
  const ownedMap=new Map();
  const avatarFrames=[],medals=[],badges=[],titleItems=[],souvenirs=[],jiubiItems=[],makeupItems=[],coinWins=[];
  let jiubiTotal=0,makeupTotal=0;
  for(const row of invRows){
   const meta=catalog.get(row.productId);
   const item={
    productId:row.productId,
    name:meta?.name||row.productId,
    description:meta?.description||'',
    series:meta?.series||'',
    rarity:meta?.rarity||'N',
    kind:meta?.kind||'souvenir',
    grantAmount:meta?.grantAmount||1,
    quantity:row.quantity,
    firstAt:row.firstAt,
    image:meta?.image||null,
    thumb:meta?.thumb||null
   };
   ownedMap.set(row.productId,item);
   if(item.kind==='avatar_frame')avatarFrames.push(item);
   else if(item.kind==='medal')medals.push(item);
   else if(item.kind==='badge')badges.push(item);
   else if(item.kind==='title')titleItems.push(item);
   else if(item.kind==='jiubi'){jiubiItems.push(item);jiubiTotal+=row.quantity}
   else if(item.kind==='makeup_checkin'){makeupItems.push(item);makeupTotal+=row.quantity}
   else if(item.kind==='coins')coinWins.push(item);
   else souvenirs.push(item);
  }

  const eqRow=db.prepare('SELECT avatar_frame_id,medal_id,medal_ids_json,avatar_source,equipped_title_product_id,updated_at FROM winter_resident_cosmetics WHERE user_id=?').get(userId);
  const resolveEquipped=(productId,expectedKind)=>{
   if(!productId)return null;
   const item=ownedMap.get(productId);
   if(!item||item.kind!==expectedKind)return null;
   return item;
  };
  const equippedMedals=parseMedalIds(eqRow).map(id=>resolveEquipped(id,'medal')).filter(Boolean).slice(0,MAX_DISPLAY_MEDALS);
  const boundOc=typeof getBoundOc==='function'?getBoundOc(userId):null;
  const rawSource=eqRow?(eqRow.avatar_source==='oc'?'oc':'default'):(boundOc?.avatarUrl?'oc':'default');
  const avatarSource=(rawSource==='oc'&&boundOc?.avatarUrl)?'oc':'default';

  const gachaTitles=titleItems.map(item=>({
   id:'prod:'+item.productId,
   productId:item.productId,
   name:item.name,
   plateImage:item.image||null,
   rarity:item.rarity,
   quantity:item.quantity,
   grantedAt:item.firstAt,
   source:'gacha'
  }));
  let achieveTitles=[],achieveEquipped=null;
  const titlesSvc=typeof getTitles==='function'?getTitles():null;
  if(titlesSvc){
   try{
    const t=titlesSvc.read(userId);
    achieveTitles=(t.owned||[]).map(x=>({...x,plateImage:null,source:'achievement'}));
    achieveEquipped=t.equipped||null;
   }catch{}
  }
  const allOwnedTitles=[...gachaTitles,...achieveTitles];
  const eqTitleProd=resolveEquipped(eqRow?.equipped_title_product_id,'title');
  const activeTitleId=eqTitleProd?('prod:'+eqTitleProd.productId):achieveEquipped;
  const activeTitleObj=activeTitleId?(allOwnedTitles.find(x=>x.id===activeTitleId)||null):null;
  const titlesInfo={owned:allOwnedTitles,equipped:activeTitleObj?activeTitleObj.id:null};

  const result={
   equipped:{
    avatarFrame:resolveEquipped(eqRow?.avatar_frame_id,'avatar_frame'),
    medal:equippedMedals[0]||null,
    medals:equippedMedals,
    avatarSource,
    avatarUrl:avatarSource==='oc'?boundOc.avatarUrl:null,
    title:activeTitleObj?{id:activeTitleObj.id,name:activeTitleObj.name,plateImage:activeTitleObj.plateImage||null}:null,
    boundOc,
    updatedAt:eqRow?.updated_at||null
   },
   titles:titlesInfo,
   summary:{jiubiTotal,makeupTotal},
   unlocked:{
    avatarFrames,
    medals,
    badges,
    titles:titleItems,
    souvenirs,
    jiubiItems,
    makeupItems,
    coinWins
   }
  };
  if(includeIdentity&&typeof getIdentity==='function')result.identity=getIdentity(userId);
  return result;
 }

 function read(userId){
  verify(userId);
  return readForUser(userId);
 }

 function equippedSummary(userId){
  return readForUser(userId,{includeIdentity:false}).equipped;
 }

 function verifyOwnedKind(userId,productId,expectedKind,label){
  const owned=db.prepare('SELECT quantity FROM winter_inventory WHERE user_id=? AND product_id=?').get(userId,productId);
  if(!owned||owned.quantity<=0)fail(403,'尚未解锁该'+label+'，无法佩戴');
  const prodRow=db.prepare('SELECT published FROM winter_products WHERE id=?').get(productId);
  const pub=prodRow?.published?JSON.parse(prodRow.published):null;
  const kind=pub?.kind||'souvenir';
  if(!pub||kind!==expectedKind)fail(400,'该物品不是可佩戴的'+label);
 }

 function equip(userId,body){
  verify(userId);
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'请提交有效的装扮设置');
  const slot=String(body.slot||'');
  if(!['avatar_frame','medal','medals','avatar_source','title'].includes(slot)){
   fail(400,'无效的装扮槽位，支持 avatar_frame、medal、medals、avatar_source 或 title');
  }

  if(slot==='title'){
   const titlesSvc=typeof getTitles==='function'?getTitles():null;
   const titleId=body.titleId===null||body.titleId===undefined||body.titleId===''?null:String(body.titleId).trim();
   if(titleId!==null&&!titleId.startsWith('prod:')){
    if(!titlesSvc)fail(503,'称号系统暂不可用');
    titlesSvc.equip(userId,{titleId});
   }
   return tx(()=>{
    const cur=db.prepare('SELECT avatar_frame_id,medal_id,medal_ids_json,avatar_source FROM winter_resident_cosmetics WHERE user_id=?').get(userId);
    const nextMedals=parseMedalIds(cur);
    let nextTitleProd=null;
    if(titleId===null){
     db.prepare('DELETE FROM resident_equipped_title WHERE user_id=?').run(userId);
     nextTitleProd=null;
    }else if(titleId.startsWith('prod:')){
     const pid=titleId.slice(5);
     verifyOwnedKind(userId,pid,'title','头衔');
     db.prepare('DELETE FROM resident_equipped_title WHERE user_id=?').run(userId);
     nextTitleProd=pid;
    }else{
     nextTitleProd=null;
    }
    const defaultSrc=(!cur&&typeof getBoundOc==='function'&&getBoundOc(userId)?.avatarUrl)?'oc':'default';
    db.prepare(`INSERT INTO winter_resident_cosmetics(user_id,avatar_frame_id,medal_id,medal_ids_json,avatar_source,equipped_title_product_id,updated_at) VALUES(?,?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET equipped_title_product_id=excluded.equipped_title_product_id,updated_at=excluded.updated_at`)
     .run(userId,cur?.avatar_frame_id??null,nextMedals[0]||null,JSON.stringify(nextMedals),cur?(cur.avatar_source==='oc'?'oc':'default'):defaultSrc,nextTitleProd,now());
    audit?.('winter.cosmetics.equip',{userId,slot:'title',titleId});
    return readForUser(userId);
   });
  }

  return tx(()=>{
   const cur=db.prepare('SELECT avatar_frame_id,medal_id,medal_ids_json,avatar_source FROM winter_resident_cosmetics WHERE user_id=?').get(userId);
   let nextFrame=cur?.avatar_frame_id??null;
   let nextMedals=parseMedalIds(cur);
   let nextSource=cur?(cur.avatar_source==='oc'?'oc':'default'):((typeof getBoundOc==='function'&&getBoundOc(userId)?.avatarUrl)?'oc':'default');

   if(slot==='avatar_frame'){
    const productId=body.productId===null||body.productId===undefined||body.productId===''?null:String(body.productId).trim();
    if(productId!==null)verifyOwnedKind(userId,productId,'avatar_frame','头像框');
    nextFrame=productId;
    audit?.('winter.cosmetics.equip',{userId,slot,productId});
   }else if(slot==='medal'){
    const productId=body.productId===null||body.productId===undefined||body.productId===''?null:String(body.productId).trim();
    if(productId!==null)verifyOwnedKind(userId,productId,'medal','勋章');
    nextMedals=productId?[productId]:[];
    audit?.('winter.cosmetics.equip',{userId,slot,productId});
   }else if(slot==='medals'){
    if(!Array.isArray(body.productIds))fail(400,'请提交有效的展示勋章列表');
    const seen=new Set(),clean=[];
    for(const raw of body.productIds){
     const id=String(raw||'').trim();
     if(!id||seen.has(id))continue;
     seen.add(id);clean.push(id);
    }
    if(clean.length>MAX_DISPLAY_MEDALS)fail(400,'最多同时展示 '+MAX_DISPLAY_MEDALS+' 枚勋章');
    for(const id of clean)verifyOwnedKind(userId,id,'medal','勋章');
    nextMedals=clean;
    audit?.('winter.cosmetics.equip',{userId,slot,productIds:clean});
   }else if(slot==='avatar_source'){
    const source=String(body.source||'');
    if(source!=='default'&&source!=='oc')fail(400,'头像来源仅支持 default 或 oc');
    if(source==='oc'){
     const bound=typeof getBoundOc==='function'?getBoundOc(userId):null;
     if(!bound)fail(403,'当前账号尚未由岛主绑定专属 OC');
     if(!bound.avatarUrl)fail(400,'专属 OC 尚未上传头像裁剪图，请联系岛主在后台上传');
    }
    nextSource=source;
    audit?.('winter.cosmetics.equip',{userId,slot,source});
   }

   const primaryMedal=nextMedals[0]||null;
   db.prepare(`INSERT INTO winter_resident_cosmetics(user_id,avatar_frame_id,medal_id,medal_ids_json,avatar_source,updated_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET avatar_frame_id=excluded.avatar_frame_id,medal_id=excluded.medal_id,medal_ids_json=excluded.medal_ids_json,avatar_source=excluded.avatar_source,updated_at=excluded.updated_at`)
    .run(userId,nextFrame,primaryMedal,JSON.stringify(nextMedals),nextSource,now());
   return readForUser(userId);
  });
 }

 return {read,equip,equippedSummary};
}
