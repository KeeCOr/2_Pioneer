import { traceTerrainContours, terrainDetailOpacity, terrainSpriteVisible, simplifyTerrainRing } from './terrainDetailGeometry.js';

const detailCache=new WeakMap();
const layerCache=new WeakMap();
const ready=image=>image.complete&&image.naturalWidth>0;
const seed=(x,y)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);};

function smoothPath(loops,sx=1,sy=1){
 const path=new Path2D();
 for(const loop of loops){
  const ring=simplifyTerrainRing(loop);
  path.moveTo(ring[0][0]*sx,ring[0][1]*sy);
  for(let i=0;i<ring.length;i++){
   const a=ring[(i+ring.length-1)%ring.length],b=ring[i],c=ring[(i+1)%ring.length],d=ring[(i+2)%ring.length];
   path.bezierCurveTo((b[0]+(c[0]-a[0])/6)*sx,(b[1]+(c[1]-a[1])/6)*sy,(c[0]-(d[0]-b[0])/6)*sx,(c[1]-(d[1]-b[1])/6)*sy,c[0]*sx,c[1]*sy);
  }
  path.closePath();
 }
 return path;
}
function imageData(image,width=image.naturalWidth,height=image.naturalHeight){
 const c=document.createElement('canvas');c.width=width;c.height=height;
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,width,height);
 return ctx.getImageData(0,0,width,height).data;
}
function materialCells(image){
 const sourceSize=image.naturalWidth/4,size=1024;
 return Array.from({length:8},(_,index)=>{
  // Toroidal feathered patches hide source edges without a mirrored quilt.
  const c=document.createElement('canvas');c.width=size;c.height=size;
  const ctx=c.getContext('2d');
  ctx.drawImage(image,index%4*sourceSize,Math.floor(index/4)*sourceSize,sourceSize,sourceSize,0,0,size,size);
  const patch=document.createElement('canvas');patch.width=320;patch.height=320;
  const pc=patch.getContext('2d');
  for(let i=0;i<100;i++){
   pc.clearRect(0,0,320,320);pc.save();pc.translate(160,160);pc.rotate(seed(i,index)*Math.PI*2);
   pc.drawImage(image,index%4*sourceSize,Math.floor(index/4)*sourceSize,sourceSize,sourceSize,-228,-228,456,456);pc.restore();
   const fade=pc.createRadialGradient(160,160,36,160,160,155);fade.addColorStop(0,'#fff');fade.addColorStop(1,'#fff0');
   pc.globalCompositeOperation='destination-in';pc.fillStyle=fade;pc.fillRect(0,0,320,320);pc.globalCompositeOperation='source-over';
   const x=seed(i*3+1,index)*size-160,y=seed(i*7+3,index+2)*size-160;
   for(const dx of [-size,0,size])for(const dy of [-size,0,size])if(x+dx< size&&x+dx+320>0&&y+dy<size&&y+dy+320>0)ctx.drawImage(patch,x+dx,y+dy);
  }
  return c;
 });
}
function biomeWeights(x,y){
 const ellipse=(cx,cy,rx,ry)=>Math.max(0,Math.min(1,(1-Math.hypot((x-cx)/rx,(y-cy)/ry))*3));
 const north=22+Math.sin(x*.18)*2;
 const snow=Math.max(Math.max(0,Math.min(1,(north-y)/5)),ellipse(34,14,13,17));
 const desert=Math.max(ellipse(50,54,12,9),ellipse(62,56,7,10),ellipse(74,40,12,6),ellipse(84,82,9,8),ellipse(17,43,4,7));
 const tropical=Math.max(ellipse(29,67,9,10),ellipse(51,67,9,9),ellipse(76,61,10,12));
 const forest=Math.max(ellipse(20,30,15,11),ellipse(65,31,26,10),ellipse(48,34,8,10))*(1-snow);
 const savanna=Math.max(ellipse(51,76,10,10),ellipse(31,78,7,7),ellipse(83,86,10,8))*(1-desert);
 return [1,forest,desert,snow,0,tropical,savanna];
}
function makeDetail(mask,art,materials){
 const cached=detailCache.get(art);
 if(cached?.mask===mask&&cached.materials===materials)return cached;
 const width=mask.naturalWidth,height=mask.naturalHeight;
 const alpha=imageData(mask),binary=new Uint8Array(width*height);
 for(let i=0;i<binary.length;i++)binary[i]=alpha[i*4+3]>24?1:0;
 const landPath=smoothPath(traceTerrainContours(binary,width,height));
 const cols=256,rows=Math.round(cols*height/width);
 const labels=new Uint8Array(cols*rows);
 const biomes=Array.from({length:7},()=>{const canvas=document.createElement('canvas');canvas.width=cols;canvas.height=rows;return{canvas,data:new Uint8ClampedArray(cols*rows*4),bounds:{left:width,top:height,right:0,bottom:0}};});
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const weights=biomeWeights(x/cols*100,y/rows*100),i=y*cols+x;
  let chosen=0;
  for(let kind=1;kind<weights.length;kind++){
   if(weights[kind]>.45)chosen=kind;
   biomes[kind].data[i*4+3]=Math.round(weights[kind]*255);
   if(weights[kind]>.005){const b=biomes[kind].bounds;b.left=Math.min(b.left,x/cols*width);b.right=Math.max(b.right,(x+1)/cols*width);b.top=Math.min(b.top,y/rows*height);b.bottom=Math.max(b.bottom,(y+1)/rows*height);}
  }
  labels[i]=chosen;
 }
 for(const biome of biomes)biome.canvas.getContext('2d').putImageData(new ImageData(biome.data,cols,rows),0,0);
 const features=[];
 // World-anchored small painted groves: their high-resolution cells are never
 // enlarged with the full map bitmap. Only visible sprites are submitted.
 for(let y=3;y<height;y+=12)for(let x=3;x<width;x+=12){
  const rx=seed(x,y),ry=seed(y,x),px=x+rx*5,py=y+ry*5;
  if(!binary[Math.floor(py)*width+Math.floor(px)])continue;
  const kind=labels[Math.min(rows-1,Math.floor(py/height*rows))*cols+Math.min(cols-1,Math.floor(px/width*cols))];
  if(kind===1||kind===5){if(rx>.2)features.push({x:px,y:py,tile:kind===5?4:py/height<.4?3:2,size:7+ry*4});}
  else if(kind===2&&rx>.64)features.push({x:px,y:py,tile:5,size:10+ry*4});
  else if(kind===3&&rx>.78)features.push({x:px,y:py,tile:6,size:10+ry*5});
  else if(kind===6&&rx>.67)features.push({x:px,y:py,tile:7,size:7+ry*3});
 }
 // Mountain chains use the same world projection and remain decorative.
 const chains=[[[8,22],[13,29],[17,38],[20,44]],[[27,64],[27.5,74],[28.5,85],[27.5,94]],[[47,38],[50,39],[52,41]],[[61,47],[65,48],[69,49],[73,49]],[[54,65],[55,72],[53,81]],[[60,25],[59,32],[59,38]]];
 for(const chain of chains)for(let k=1;k<chain.length;k++){
  const a=chain[k-1],b=chain[k],dx=(b[0]-a[0])/100*width,dy=(b[1]-a[1])/100*height;
  const count=Math.ceil(Math.hypot(dx,dy)/10);
  for(let i=0;i<count;i++){
   const x=a[0]/100*width+dx*i/count,y=a[1]/100*height+dy*i/count;
   if(binary[Math.round(y)*width+Math.round(x)])features.push({x,y,tile:y/height<.55?0:1,size:15+seed(x,y)*4});
  }
 }
 features.sort((a,b)=>a.y-b.y);
 const detail={mask,materials,width,height,landPath,biomes,features,cells:materialCells(materials)};
 detailCache.set(art,detail);return detail;
}

export function drawTerrainDetail(ctx,{mask,art,materials,features,width,height,zoom,vx,vy}){
 const opacity=terrainDetailOpacity(zoom);
 if(!opacity||![mask,art,materials,features].every(ready))return {opacity:0,drawn:0};
 const detail=makeDetail(mask,art,materials),sx=width*zoom/detail.width,sy=height*zoom/detail.height;
 const tileWidth=features.naturalWidth/4,tileHeight=features.naturalHeight/2;
 const patternWidth=Math.min(28,360/Math.max(sx,sy));
 const patterns=detail.cells.map(cell=>{const p=ctx.createPattern(cell,'repeat');p.setTransform(new DOMMatrix().scale(patternWidth/cell.width));return p;});
 let drawn=0;
 ctx.save();ctx.globalAlpha=opacity;ctx.translate(vx,vy);ctx.scale(sx,sy);
 ctx.fillStyle=patterns[0];ctx.shadowColor='#58bfb0';ctx.shadowBlur=8;
 ctx.fill(detail.landPath,'evenodd');ctx.shadowBlur=0;
 ctx.save();ctx.clip(detail.landPath,'evenodd');
 let layer=layerCache.get(ctx);
 if(!layer){layer=document.createElement('canvas');layerCache.set(ctx,layer);}
 if(layer.width!==ctx.canvas.width||layer.height!==ctx.canvas.height){layer.width=ctx.canvas.width;layer.height=ctx.canvas.height;}
 const lc=layer.getContext('2d'),worldTransform=ctx.getTransform();
 for(let kind=1;kind<detail.biomes.length;kind++){
  const {canvas:blend,bounds:b}=detail.biomes[kind];
  if(vx+b.right*sx<0||vx+b.left*sx>width||vy+b.bottom*sy<0||vy+b.top*sy>height)continue;
  lc.setTransform(1,0,0,1,0,0);lc.clearRect(0,0,layer.width,layer.height);
  lc.setTransform(worldTransform);lc.globalCompositeOperation='source-over';lc.fillStyle=patterns[kind];lc.fillRect(0,0,detail.width,detail.height);
  lc.globalCompositeOperation='destination-in';lc.drawImage(blend,0,0,detail.width,detail.height);lc.globalCompositeOperation='source-over';
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(layer,0,0);ctx.restore();
 }
 for(const item of detail.features){
  if(!terrainSpriteVisible(vx+item.x*sx,vy+item.y*sy,item.size*Math.max(sx,sy),width,height))continue;
  ctx.drawImage(features,item.tile%4*tileWidth,Math.floor(item.tile/4)*tileHeight,tileWidth,tileHeight,item.x-item.size/2,item.y-item.size/2,item.size,item.size);
  drawn++;
 }
 ctx.restore();ctx.strokeStyle='#d7c697';ctx.lineWidth=1.15/Math.max(sx,sy);ctx.stroke(detail.landPath);
 ctx.restore();return {opacity,drawn};
}

export function terrainDetailReady(mask,art,materials,features){return [mask,art,materials,features].every(ready);}
