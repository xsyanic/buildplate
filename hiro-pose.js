function solveLinearSystem(matrix,values){
  const size=values.length;
  const rows=matrix.map((row,i)=>[...row,values[i]]);
  for(let column=0;column<size;column++){
    let pivot=column;
    for(let row=column+1;row<size;row++){
      if(Math.abs(rows[row][column])>Math.abs(rows[pivot][column]))pivot=row;
    }
    if(Math.abs(rows[pivot][column])<1e-10)return null;
    [rows[column],rows[pivot]]=[rows[pivot],rows[column]];
    const divisor=rows[column][column];
    for(let j=column;j<=size;j++)rows[column][j]/=divisor;
    for(let row=0;row<size;row++){
      if(row===column)continue;
      const factor=rows[row][column];
      for(let j=column;j<=size;j++)rows[row][j]-=factor*rows[column][j];
    }
  }
  return rows.map(row=>row[size]);
}

export function planePose(quad,width,height){
  const plane=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]],matrix=[],values=[];
  for(let i=0;i<4;i++){
    const [x,z]=plane[i],{x:u,y:v}=quad[i];
    matrix.push([x,z,1,0,0,0,-u*x,-u*z]);values.push(u);
    matrix.push([0,0,0,x,z,1,-v*x,-v*z]);values.push(v);
  }
  const solved=solveLinearSystem(matrix,values);
  if(!solved)return null;
  const h=[...solved,1],cx=width/2,cy=height/2;
  const a=h[0]-cx*h[6],b=h[1]-cx*h[7];
  const c=h[3]-cy*h[6],d=h[4]-cy*h[7];
  const denominator=h[6]*h[7];
  const focalSquared=-(a*b+c*d)/denominator;
  const fallback=Math.max(width,height)/(2*Math.tan(Math.PI/6));
  const focal=Number.isFinite(focalSquared)&&focalSquared>0
    ? Math.sqrt(focalSquared):fallback;
  if(focal<Math.max(width,height)*.35||focal>Math.max(width,height)*5)return null;
  const first=[a/focal,c/focal,h[6]],second=[b/focal,d/focal,h[7]];
  const thirdColumn=[(h[2]-cx*h[8])/focal,(h[5]-cy*h[8])/focal,h[8]];
  const length=v=>Math.hypot(...v);
  const scale=2/(length(first)+length(second));
  const normalize=v=>{const n=length(v);return v.map(value=>value/n)};
  const r1=normalize(first);
  const projection=second.reduce((sum,value,i)=>sum+value*r1[i],0);
  const r2=normalize(second.map((value,i)=>value-projection*r1[i]));
  const r3=[
    r1[1]*r2[2]-r1[2]*r2[1],
    r1[2]*r2[0]-r1[0]*r2[2],
    r1[0]*r2[1]-r1[1]*r2[0]
  ];
  const translation=thirdColumn.map(value=>value*scale);
  if(translation[2]<=0)return null;
  return{r1,r2,r3,translation,focal,cx,cy};
}
