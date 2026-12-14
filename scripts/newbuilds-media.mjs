import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const selectionPath = process.argv[2];
if (!selectionPath) throw new Error('Usage: node scripts/newbuilds-media.mjs <selection.json> [--apply]');
const apply = process.argv.includes('--apply');
const selection = JSON.parse(await fs.readFile(selectionPath, 'utf8'));
const cache = path.resolve('artifacts/newbuilds-media');
await fs.mkdir(cache, {recursive:true});
const catalog = JSON.parse(await fs.readFile('src/data/newbuilds.json', 'utf8'));
const developers = JSON.parse(await fs.readFile('src/data/developers.json', 'utf8'));
const results = [];
const failures = [];
const keys = new Set();
for (const row of selection.items) {
  if (keys.has(`${row.slug}/${row.key}`)) throw new Error(`Duplicate media key: ${row.slug}/${row.key}`);
  keys.add(`${row.slug}/${row.key}`);
  const knownTarget = row.role === 'logo' ? developers.items.some(d=>d.id===row.slug) : catalog.items.some(i=>i.slug===row.slug);
  if (!knownTarget || !/^[a-z0-9-]+$/.test(row.key) || !['cover','gallery','floorplan','masterplan','logo'].includes(row.role)) throw new Error(`Invalid selection: ${row.slug}/${row.key}`);
  const hash=createHash('sha256').update(row.url).digest('hex');
  const original=path.join(cache,hash);
  try {
    let data;
    try { data=await fs.readFile(original); } catch {
      const response=await fetch(row.url,{signal:AbortSignal.timeout(25000)});
      if(!response.ok)throw new Error(`HTTP ${response.status}`);
      if(Number(response.headers.get('content-length'))>20_000_000)throw new Error('Image exceeds 20 MB');
      data=Buffer.from(await response.arrayBuffer());
      if(data.length>20_000_000)throw new Error('Image exceeds 20 MB');
      await fs.writeFile(original,data);
    }
    const meta=await sharp(data).metadata();
    if(!meta.width||!meta.height||meta.width<(row.role==='logo'?64:240)||meta.height<(row.role==='logo'?20:160))throw new Error('Insufficient image dimensions');
    const preview=await sharp(data).rotate().resize(280,180,{fit:'contain',background:'#ffffff'}).jpeg({quality:85}).toBuffer();
    results.push({...row,cache:original,preview,width:meta.width,height:meta.height,sha256:createHash('sha256').update(data).digest('hex')});
  } catch(error) {failures.push({slug:row.slug,key:row.key,url:row.url,error:error.message});}
}
// Review sheets are evidence; no project image is published before explicit visual review.
for(let start=0;start<results.length;start+=24){
  const group=results.slice(start,start+24), width=1120,height=Math.ceil(group.length/4)*220;
  const layers=[];
  for(let n=0;n<group.length;n++){
    const r=group[n],left=(n%4)*280,top=Math.floor(n/4)*220;
    layers.push({input:r.preview,left,top});
    layers.push({input:Buffer.from(`<svg width="280" height="40"><rect width="280" height="40" fill="white"/><text x="8" y="17" font-size="12">${r.slug}</text><text x="8" y="33" font-size="12">${r.key} · ${r.width}x${r.height}</text></svg>`),left,top:top+180});
  }
  await sharp({create:{width,height,channels:3,background:'white'}}).composite(layers).jpeg({quality:90}).toFile(path.join(cache,`review-${start/24+1}.jpg`));
}
await fs.writeFile(path.join(cache,'download-results.json'),JSON.stringify({results:results.map(({preview,...r})=>r),failures},null,2));
if(apply){
  if(failures.some(f=>selection.items.some(r=>r.reviewed && r.url===f.url)))throw new Error('A reviewed image could not be downloaded; catalog unchanged');
  const selected=results.filter(r=>r.reviewed===true);
  if(!selected.length)throw new Error('No visually reviewed images');
  for(const r of selected){
    if(!r.alt||!r.sourcePage||!r.reviewedAt)throw new Error(`Missing attribution/review: ${r.key}`);
    const item=r.role==='logo'?developers.items.find(d=>d.id===r.slug):catalog.items.find(i=>i.slug===r.slug), data=await fs.readFile(r.cache), variants=[];
    const dir=`assets/images/${r.role==='logo'?'developers':'newbuilds'}/${r.slug}`; await fs.mkdir(dir,{recursive:true});
    const widths=[...new Set([640,960,1440].map(w=>Math.min(w,r.width)))];
    for(const w of widths){const src=`${dir}/regional-${r.key}-${w}.webp`;await sharp(data).rotate().resize({width:w,withoutEnlargement:true}).webp({quality:r.role==='floorplan'?94:87}).toFile(src);variants.push({src,width:w});}
    const max=variants.at(-1),meta=await sharp(max.src).metadata();
    const media={...max,height:meta.height,srcset:variants,alt:r.alt,source_url:r.url,source_page:r.sourcePage,source_type:r.sourceType||'official',checkedAt:r.reviewedAt,sha256:r.sha256,type:r.role};
    if(r.role==='logo'){item.logo=media;continue;}
    const field=r.role==='floorplan'?'floorplans':'images';item[field]||=[];
    item[field]=item[field].filter(m=>m.source_url!==r.url);item[field].push(media);
    if(r.role==='cover'){
      if(item.cover?.src && item.cover.src!==media.src){item.legacyMedia||=[];if(!item.legacyMedia.some(m=>m.src===item.cover.src))item.legacyMedia.push(item.cover);}
      item.cover=media;
    }
  }
  await fs.writeFile('src/data/newbuilds.json',JSON.stringify(catalog,null,2)+'\n');
  await fs.writeFile('src/data/developers.json',JSON.stringify(developers,null,2)+'\n');
  console.log(`Applied ${selected.length} reviewed images.`);
}
console.log(`Downloaded ${results.length}; unavailable ${failures.length}. Review sheets: ${cache}`);
if(failures.length)console.log(JSON.stringify(failures));
