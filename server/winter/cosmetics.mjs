const fail=(status,message)=>{throw Object.assign(Error(message),{status})};

const SLOTS={
 avatar_frame:{col:'avatar_frame_id',label:'头像框'},
 medal:{col:'medal_id',label:'勋章'}
};

export function createCosmetics({db,tx,now,verify,audit}){
 db.exec(`CREATE TABLE IF NOT EXISTS winter_resident_cosmetics(
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  avatar_frame_id TEXT,
  medal_id TEXT,
  updated_at TEXT NOT NULL
 );`);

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
    kind:['souvenir','medal','avatar_frame'].includes(p.kind)?p.kind:'souvenir',
    image:p.assets?.front||p.assets?.thumb||null,
    thumb:p.assets?.thumb||p.assets?.front||null,
    assets:p.assets||{}
   });
  }
  return map;
 }

 function readForUser(userId){
  const catalog=publishedMap();
  const invRows=db.prepare('SELECT product_id AS productId,quantity,first_at AS firstAt FROM winter_inventory WHERE user_id=? AND quantity>0 ORDER BY first_at DESC,product_id ASC').all(userId);
  const ownedMap=new Map();
  const avatarFrames=[],medals=[],souvenirs=[];
  for(const row of invRows){
   const meta=catalog.get(row.productId);
   const item={
    productId:row.productId,
    name:meta?.name||row.productId,
    description:meta?.description||'',
    series:meta?.series||'',
    rarity:meta?.rarity||'N',
    kind:meta?.kind||'souvenir',
    quantity:row.quantity,
    firstAt:row.firstAt,
    image:meta?.image||null,
    thumb:meta?.thumb||null
   };
   ownedMap.set(row.productId,item);
   if(item.kind==='avatar_frame')avatarFrames.push(item);
   else if(item.kind==='medal')medals.push(item);
   else souvenirs.push(item);
  }

  const eqRow=db.prepare('SELECT avatar_frame_id,medal_id,updated_at FROM winter_resident_cosmetics WHERE user_id=?').get(userId);
  const resolveEquipped=(productId,expectedKind)=>{
   if(!productId)return null;
   const item=ownedMap.get(productId);
   if(!item||item.kind!==expectedKind)return null;
   return item;
  };
  return {
   equipped:{
    avatarFrame:resolveEquipped(eqRow?.avatar_frame_id,'avatar_frame'),
    medal:resolveEquipped(eqRow?.medal_id,'medal'),
    updatedAt:eqRow?.updated_at||null
   },
   unlocked:{
    avatarFrames,
    medals,
    souvenirs
   }
  };
 }

 function read(userId){
  verify(userId);
  return readForUser(userId);
 }

 function equippedSummary(userId){
  return readForUser(userId).equipped;
 }

 function equip(userId,body){
  verify(userId);
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'请提交有效的装扮设置');
  const slot=String(body.slot||'');
  const spec=SLOTS[slot];
  if(!spec)fail(400,'无效的装扮槽位，仅支持 avatar_frame 或 medal');
  const productId=body.productId===null||body.productId===undefined||body.productId===''?null:String(body.productId).trim();

  return tx(()=>{
   if(productId!==null){
    const owned=db.prepare('SELECT quantity FROM winter_inventory WHERE user_id=? AND product_id=?').get(userId,productId);
    if(!owned||owned.quantity<=0)fail(403,'尚未解锁该'+spec.label+'，无法佩戴');
    const prodRow=db.prepare('SELECT published FROM winter_products WHERE id=?').get(productId);
    const pub=prodRow?.published?JSON.parse(prodRow.published):null;
    const kind=pub?.kind||'souvenir';
    if(!pub||kind!==slot)fail(400,'该物品不是可佩戴的'+spec.label);
   }
   const cur=db.prepare('SELECT avatar_frame_id,medal_id FROM winter_resident_cosmetics WHERE user_id=?').get(userId);
   const nextFrame=slot==='avatar_frame'?productId:(cur?.avatar_frame_id??null);
   const nextMedal=slot==='medal'?productId:(cur?.medal_id??null);
   db.prepare(`INSERT INTO winter_resident_cosmetics(user_id,avatar_frame_id,medal_id,updated_at) VALUES(?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET avatar_frame_id=excluded.avatar_frame_id,medal_id=excluded.medal_id,updated_at=excluded.updated_at`)
    .run(userId,nextFrame,nextMedal,now());
   audit?.('winter.cosmetics.equip',{userId,slot,productId});
   return readForUser(userId);
  });
 }

 return {read,equip,equippedSummary};
}
