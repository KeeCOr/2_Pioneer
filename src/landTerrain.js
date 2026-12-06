const surfaces = new WeakMap();

// Keep the original navigation map's alpha silhouette. Generated art supplies
// only the terrain color, never a replacement coastline or game coordinate.
export function getLandTerrainSurface(mask, art) {
 if (!mask.complete || !mask.naturalWidth || !art.complete || !art.naturalWidth) return null;
 const cached=surfaces.get(art);
 if(cached?.mask===mask)return cached.canvas;
 const canvas=document.createElement('canvas');
 canvas.width=Math.max(mask.naturalWidth,art.naturalWidth);
 canvas.height=Math.round(canvas.width*mask.naturalHeight/mask.naturalWidth);
 const ctx=canvas.getContext('2d');
 ctx.drawImage(mask,0,0,canvas.width,canvas.height);
 ctx.globalCompositeOperation='source-in';
 ctx.fillStyle='#a6ae78';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.globalCompositeOperation='source-atop';
 ctx.drawImage(art,0,0,canvas.width,canvas.height);
 ctx.globalCompositeOperation='source-over';
 surfaces.set(art,{mask,canvas});
 return canvas;
}
