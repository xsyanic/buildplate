import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInThisContext} from 'node:vm';
import test from 'node:test';

let result;
globalThis.self={postMessage(value){result=value}};
const workerSource=await readFile(new URL('../hiro/hiro-detector-worker.js',import.meta.url),'utf8');
runInThisContext(workerSource);

function detect(size=0,{frame=true}={}){
  const width=720,height=405,pixels=new Uint8ClampedArray(width*height*4);
  for(let i=0;i<width*height;i++){
    pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=180;
    pixels[i*4+3]=255;
  }
  if(size){
    const left=Math.floor(width/2-size/2),top=Math.floor(height/2-size/2);
    const border=Math.max(2,Math.round(size*.12));
    for(let y=top;y<top+size;y++)for(let x=left;x<left+size;x++){
      const dark=frame&&(x<left+border||x>=left+size-border||
        y<top+border||y>=top+size-border);
      const value=dark?10:245,index=(y*width+x)*4;
      pixels[index]=pixels[index+1]=pixels[index+2]=value;
    }
  }
  self.onmessage({data:{pixels:pixels.buffer,width,height,time:1}});
  return result;
}

test('detects white squares surrounded by a dark square frame',()=>{
  assert.ok(detect(16).quad);
  assert.ok(detect(20).quad);
});

test('rejects a white square without a dark surrounding frame',()=>{
  assert.equal(detect(32,{frame:false}).quad,null);
});

test('does not detect an unmarked uniform frame',()=>{
  assert.equal(detect().quad,null);
});

test('accepts scanner-filtered pixels and falls back to the raw frame',()=>{
  const width=720,height=405,pixels=new Uint8ClampedArray(width*height*4);
  const filtered=new Uint8ClampedArray(pixels.length);
  for(let i=0;i<pixels.length;i+=4){
    pixels[i]=pixels[i+1]=pixels[i+2]=180;
    pixels[i+3]=255;
    filtered[i]=filtered[i+1]=filtered[i+2]=0;
    filtered[i+3]=255;
  }
  const left=Math.floor(width/2-40),top=Math.floor(height/2-40);
  for(let y=top;y<top+80;y++)for(let x=left;x<left+80;x++){
    const index=(y*width+x)*4;
    for(let c=0;c<3;c++){
      pixels[index+c]=x<left+10||x>=left+70||y<top+10||y>=top+70?10:245;
      filtered[index+c]=pixels[index+c];
    }
  }
  self.onmessage({data:{
    pixels:pixels.buffer,filteredPixels:filtered.buffer,
    width,height,time:1,allowClipped:true
  }});
  assert.ok(result.quad);
  assert.equal(result.detectionMode,'scanner');
});

test('falls back to raw pixels when the scanner filter finds no marker',()=>{
  const width=720,height=405,pixels=new Uint8ClampedArray(width*height*4);
  for(let i=0;i<pixels.length;i+=4){
    pixels[i]=pixels[i+1]=pixels[i+2]=180;
    pixels[i+3]=255;
  }
  const left=Math.floor(width/2-40),top=Math.floor(height/2-40);
  for(let y=top;y<top+80;y++)for(let x=left;x<left+80;x++){
    const dark=x<left+10||x>=left+70||y<top+10||y>=top+70;
    const index=(y*width+x)*4;
    pixels[index]=pixels[index+1]=pixels[index+2]=dark?10:245;
  }
  const filtered=new Uint8ClampedArray(pixels.length);
  for(let i=0;i<filtered.length;i+=4){
    filtered[i]=filtered[i+1]=filtered[i+2]=0;
    filtered[i+3]=255;
  }
  self.onmessage({data:{
    pixels:pixels.buffer,filteredPixels:filtered.buffer,
    width,height,time:1,allowClipped:true
  }});
  assert.ok(result.quad);
  assert.equal(result.detectionMode,'raw');
});
