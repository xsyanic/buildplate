let gray=null,visited=null,queue=null;
const histogram=new Uint32Array(256);

function resizeBuffers(length){
  if(gray?.length===length)return;
  gray=new Uint8Array(length);
  visited=new Uint8Array(length);
  queue=new Int32Array(length);
}

function otsuThreshold(pixels){
  histogram.fill(0);
  let total=0,sum=0;
  for(let i=0,p=0;i<pixels.length;i+=4,p++){
    const value=(pixels[i]*77+pixels[i+1]*150+pixels[i+2]*29)>>8;
    gray[p]=value;
    histogram[value]++;
    sum+=value;
    total++;
  }
  let backgroundWeight=0,backgroundSum=0,bestVariance=-1,threshold=128;
  for(let i=0;i<256;i++){
    backgroundWeight+=histogram[i];
    if(!backgroundWeight)continue;
    const foregroundWeight=total-backgroundWeight;
    if(!foregroundWeight)break;
    backgroundSum+=i*histogram[i];
    const difference=backgroundSum/backgroundWeight-(sum-backgroundSum)/foregroundWeight;
    const variance=backgroundWeight*foregroundWeight*difference*difference;
    if(variance>bestVariance){bestVariance=variance;threshold=i}
  }
  return Math.max(45,Math.min(210,threshold));
}

function scannerThreshold(pixels){
  histogram.fill(0);
  for(let i=0,p=0;i<pixels.length;i+=4,p++){
    const value=pixels[i]===0?0:255;
    gray[p]=value;
  }
  return 128;
}

function convexHull(indices,width){
  const points=indices.map(index=>({x:index%width,y:(index/width)|0}));
  points.sort((a,b)=>a.x-b.x||a.y-b.y);
  const unique=[];
  for(const point of points){
    const last=unique[unique.length-1];
    if(!last||point.x!==last.x||point.y!==last.y)unique.push(point);
  }
  if(unique.length<4)return unique;
  const cross=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x);
  const lower=[],upper=[];
  for(const point of unique){
    while(lower.length>=2&&cross(lower[lower.length-2],lower[lower.length-1],point)<=0)lower.pop();
    lower.push(point);
  }
  for(let i=unique.length-1;i>=0;i--){
    const point=unique[i];
    while(upper.length>=2&&cross(upper[upper.length-2],upper[upper.length-1],point)<=0)upper.pop();
    upper.push(point);
  }
  lower.pop();upper.pop();
  return lower.concat(upper);
}

function quadFromHull(hull){
  if(hull.length<4)return null;
  const candidates=[];
  for(let direction=0;direction<32;direction++){
    const angle=direction*Math.PI/16,dx=Math.cos(angle),dy=Math.sin(angle);
    let best=hull[0],bestProjection=-Infinity;
    for(const point of hull){
      const projection=point.x*dx+point.y*dy;
      if(projection>bestProjection){bestProjection=projection;best=point}
    }
    if(!candidates.some(p=>Math.hypot(p.x-best.x,p.y-best.y)<3))candidates.push(best);
  }
  if(candidates.length<4)return null;
  let bestQuad=null,bestArea=0;
  for(let a=0;a<candidates.length-3;a++)
    for(let b=a+1;b<candidates.length-2;b++)
      for(let c=b+1;c<candidates.length-1;c++)
        for(let d=c+1;d<candidates.length;d++){
          const quad=[candidates[a],candidates[b],candidates[c],candidates[d]];
          const center=quad.reduce((p,q)=>({x:p.x+q.x/4,y:p.y+q.y/4}),{x:0,y:0});
          quad.sort((p,q)=>Math.atan2(p.y-center.y,p.x-center.x)-Math.atan2(q.y-center.y,q.x-center.x));
          let twiceArea=0;
          for(let i=0;i<4;i++){
            const p=quad[i],q=quad[(i+1)%4];
            twiceArea+=p.x*q.y-q.x*p.y;
          }
          const area=Math.abs(twiceArea)/2;
          if(area>bestArea){bestArea=area;bestQuad=quad.slice()}
        }
  if(!bestQuad)return null;
  const first=bestQuad.reduce((best,p,i)=>
    p.x+p.y<bestQuad[best].x+bestQuad[best].y?i:best,0);
  return bestQuad.slice(first).concat(bestQuad.slice(0,first));
}

function hasDarkSquareFrame(quad,width,height,threshold){
  const center=quad.reduce((point,corner)=>({
    x:point.x+corner.x/4,y:point.y+corner.y/4
  }),{x:0,y:0});
  const inside=[];
  for(const v of [.3,.5,.7])for(const u of [.3,.5,.7]){
    const top=quad[0],right=quad[1],bottom=quad[2],left=quad[3];
    const x=(1-u)*(1-v)*top.x+u*(1-v)*right.x+u*v*bottom.x+(1-u)*v*left.x;
    const y=(1-u)*(1-v)*top.y+u*(1-v)*right.y+u*v*bottom.y+(1-u)*v*left.y;
    inside.push(gray[Math.round(y)*width+Math.round(x)]);
  }
  inside.sort((a,b)=>a-b);
  const darkThreshold=Math.min(threshold,inside[4]*.72);
  let visibleSides=0,framedSides=0;
  for(let i=0;i<4;i++){
    const a=quad[i],b=quad[(i+1)%4],length=Math.hypot(b.x-a.x,b.y-a.y);
    const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
    let nx=mx-center.x,ny=my-center.y;
    const normalLength=Math.hypot(nx,ny);
    nx/=normalLength;ny/=normalLength;
    let tested=0,dark=0;
    for(const t of [.2,.35,.5,.65,.8])for(const fraction of [.025,.05,.075,.1,.13]){
      const x=Math.round(a.x+(b.x-a.x)*t+nx*Math.max(1,length*fraction));
      const y=Math.round(a.y+(b.y-a.y)*t+ny*Math.max(1,length*fraction));
      if(x<0||x>=width||y<0||y>=height)continue;
      tested++;
      if(gray[y*width+x]<=darkThreshold)dark++;
    }
    if(tested>=12){
      visibleSides++;
      if(dark/tested>=.55)framedSides++;
    }
  }
  return visibleSides===4?framedSides===4:framedSides>=2;
}

function findInnerWhiteBox(width,height,threshold,allowClipped=false){
  visited.fill(0);
  let best=null,bestClipped=null;
  const minArea=80;

  for(let start=0;start<gray.length;start++){
    if(visited[start])continue;
    if(gray[start]<=threshold){visited[start]=1;continue}
    let head=0,tail=0,count=0,touchesEdge=false;
    let minX=width,minY=height,maxX=-1,maxY=-1;
    const boundary=[];
    visited[start]=1;queue[tail++]=start;
    while(head<tail){
      const index=queue[head++],x=index%width,y=(index/width)|0;
      count++;
      if(x<minX)minX=x;if(x>maxX)maxX=x;
      if(y<minY)minY=y;if(y>maxY)maxY=y;
      if(x===0||y===0||x===width-1||y===height-1)touchesEdge=true;
      let isBoundary=touchesEdge&&(x===0||y===0||x===width-1||y===height-1);
      if(x>0){
        const next=index-1;
        if(gray[next]<=threshold){visited[next]=1;isBoundary=true}
        else if(!visited[next]){visited[next]=1;queue[tail++]=next}
      }
      if(x<width-1){
        const next=index+1;
        if(gray[next]<=threshold){visited[next]=1;isBoundary=true}
        else if(!visited[next]){visited[next]=1;queue[tail++]=next}
      }
      if(y>0){
        const next=index-width;
        if(gray[next]<=threshold){visited[next]=1;isBoundary=true}
        else if(!visited[next]){visited[next]=1;queue[tail++]=next}
      }
      if(y<height-1){
        const next=index+width;
        if(gray[next]<=threshold){visited[next]=1;isBoundary=true}
        else if(!visited[next]){visited[next]=1;queue[tail++]=next}
      }
      if(isBoundary)boundary.push(index);
    }
    const boxWidth=maxX-minX+1,boxHeight=maxY-minY+1;
    const aspect=boxWidth/boxHeight,fill=count/(boxWidth*boxHeight);
    if((touchesEdge&&!allowClipped)||count<minArea||boxWidth<12||boxHeight<12||
       aspect<.45||aspect>2.2||fill<.35)continue;
    const current=touchesEdge?bestClipped:best;
    if(!current||count>current.count){
      const quad=quadFromHull(convexHull(boundary,width));
      if(quad&&hasDarkSquareFrame(quad,width,height,threshold)){
        const detection={count,quad,clipped:touchesEdge};
        if(touchesEdge)bestClipped=detection;
        else best=detection;
      }
    }
  }
  return best||(allowClipped?bestClipped:null);
}

self.onmessage=event=>{
  const {pixels,filteredPixels,width,height,time,allowClipped=false}=event.data;
  const start=performance.now();
  resizeBuffers(width*height);
  let threshold,detected=null,detectionMode='raw';
  if(filteredPixels){
    threshold=scannerThreshold(new Uint8ClampedArray(filteredPixels));
    detected=findInnerWhiteBox(width,height,threshold,allowClipped);
    if(detected)detectionMode='scanner';
  }
  if(!detected){
    threshold=otsuThreshold(new Uint8ClampedArray(pixels));
    detected=findInnerWhiteBox(width,height,threshold,allowClipped);
  }
  self.postMessage({
    quad:detected?.quad||null,clipped:!!detected?.clipped,width,height,time,threshold,
    detectionMode:detected?detectionMode:'none',
    duration:Math.round(performance.now()-start)
  });
};
