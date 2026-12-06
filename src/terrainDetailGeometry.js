// Begin the existing masked detail blend before the 2.2× vessel-follow camera.
export const terrainDetailOpacity = zoom => zoom>=4?1:Math.max(0,(zoom-1.6)/2.4);
export const terrainSpriteVisible = (x,y,size,width,height) => x+size>=0&&y+size>=0&&x-size<=width&&y-size<=height;

function simplifyLine(points,tolerance){
 if(points.length<3)return points;
 const [ax,ay]=points[0],[bx,by]=points[points.length-1],dx=bx-ax,dy=by-ay;
 let max=tolerance*tolerance,index=-1;
 for(let i=1;i<points.length-1;i++){
  const [x,y]=points[i],t=dx||dy?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy))):0;
  const distance=(x-ax-dx*t)**2+(y-ay-dy*t)**2;
  if(distance>max){max=distance;index=i;}
 }
 return index<0?[points[0],points[points.length-1]]:[...simplifyLine(points.slice(0,index+1),tolerance).slice(0,-1),...simplifyLine(points.slice(index),tolerance)];
}
export function simplifyTerrainRing(ring,tolerance=1.2){
 if(ring.length<8)return ring;
 const middle=Math.floor(ring.length/2);
 return [...simplifyLine(ring.slice(0,middle+1),tolerance).slice(0,-1),...simplifyLine([...ring.slice(middle),ring[0]],tolerance).slice(0,-1)];
}

// Directed cell edges retain islands and clockwise/counterclockwise lake rings.
// No navigation data is changed: these contours are presentation geometry only.
export function traceTerrainContours(mask,width,height) {
 const stride=width+1,edges=new Map();
 const filled=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&mask[y*width+x];
 const edge=(x,y,ex,ey,dir)=>{const key=y*stride+x,list=edges.get(key)||[];list.push({end:ey*stride+ex,dir});edges.set(key,list);};
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(filled(x,y)){
  if(!filled(x,y-1))edge(x,y,x+1,y,0);
  if(!filled(x+1,y))edge(x+1,y,x+1,y+1,1);
  if(!filled(x,y+1))edge(x+1,y+1,x,y+1,2);
  if(!filled(x-1,y))edge(x,y+1,x,y,3);
 }
 const loops=[];
 while(edges.size){
  const start=edges.keys().next().value,loop=[];let key=start,dir=0;
  do{
   loop.push([key%stride,Math.floor(key/stride)]);
   const list=edges.get(key);if(!list)break;
   // At diagonal contact, turn right to keep independent islands separate.
   const rank=d=>({1:0,0:1,3:2,2:3})[(d-dir+4)%4];
   let index=0;for(let i=1;i<list.length;i++)if(rank(list[i].dir)<rank(list[index].dir))index=i;
   const next=list.splice(index,1)[0];if(!list.length)edges.delete(key);
   dir=next.dir;key=next.end;
  }while(key!==start);
  if(loop.length>=4)loops.push(loop);
 }
 return loops;
}
