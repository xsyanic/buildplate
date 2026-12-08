import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInThisContext} from 'node:vm';
import test from 'node:test';

let result;
globalThis.self={postMessage(value){result=value}};
const workerSource=await readFile(new URL('../hiro/hiro-detector-worker.js',import.meta.url),'utf8');
runInThisContext(workerSource);

function detect(size=0){
  const width=720,height=405,pixels=new Uint8ClampedArray(width*height*4);
  for(let i=0;i<width*height;i++){
    pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=180;
    pixels[i*4+3]=255;
  }
  if(size){
    const left=Math.floor(width/2-size/2),top=Math.floor(height/2-size/2);
    const border=Math.max(2,Math.round(size*.12));
    for(let y=top;y<top+size;y++)for(let x=left;x<left+size;x++){
      const dark=x<left+border||x>=left+size-border||
        y<top+border||y>=top+size-border;
      const value=dark?10:245,index=(y*width+x)*4;
      pixels[index]=pixels[index+1]=pixels[index+2]=value;
    }
  }
  self.onmessage({data:{pixels:pixels.buffer,width,height,time:1}});
  return result;
}

test('detects enclosed white squares below one tenth of a percent of frame area',()=>{
  assert.ok(detect(16).quad);
  assert.ok(detect(20).quad);
});

test('does not detect an unmarked uniform frame',()=>{
  assert.equal(detect().quad,null);
});
