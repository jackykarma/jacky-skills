// 复现实验。所有输出进入新建目录，保留原样本。运行方式见 README.md。
import fs from 'node:fs';
import {execFileSync as run} from 'node:child_process';
import {resolve,join} from 'node:path';
import {endianness} from 'node:os';
if(endianness()!=='LE')throw Error('此示例按小端写原始像素');
const ff=process.argv[2]||'ffmpeg';
run(ff,['-version']);
const folder=fs.mkdtempSync(resolve('lake-run-'));
console.log('Output',folder);
process.chdir(folder);
// Luminance signal generator. Outputs neutral light in cd/m², not 8-bit screen colours.
const W=640,H=360;
const patches=[0.01,0.1,1,10,50,100,203,400,700,1000];
function light(x,y,t=0){
 if(y>=328)return patches[Math.floor(x/64)];
 const u=x/W,v=y/H;
 const cx=0.68+0.045*t, cy=0.265;
 const d=Math.hypot((u-cx)*W,(v-cy)*H);
 const cloud=Math.max(0,Math.sin(u*10+v*16)+.65*Math.sin(u*25+v*43)+.22*Math.sin(97*u+v*129));
 let l=14+240*v**1.3+200*Math.exp(-d/87)-cloud*13;
 if(d<32)l=850+150*(1-d/32);
 const ridge=(base,amp,f)=>base+amp*(Math.sin(f*u)+0.38*Math.sin(u*29+f)+.14*Math.sin(u*76-f)+.05*Math.sin(u*150));
 if(v>ridge(.42,.056,16))l=22+u*12;
 if(v>ridge(.52,.105,9))l=3+21*u;
 if(v>ridge(.58,.09,12))l=2+4*u;
 if(v>.62){
   const yv=v-.62;
   const waves=Math.sin(y*2.33+Math.sin(u*65)+u*9)+.6*Math.sin(y*5.84+Math.sin(u*36)+u*21);
   const ref= Math.exp(-((u-cx)**2)/(.002+.026*yv*yv));
   l=8+32*(1-yv*3)+waves*4+ref*(30+640*Math.max(0,waves/1.6)**2);
 }
 if(v>.53+u*.94+.02*Math.sin(u*63)||v>.75+(1-u)*.82+.03*Math.sin(u*63))l=.12+Math.sin(x*2.21+y*1.246)**2*.92;
 for(const [pos,height] of [[68,119],[94,76],[132,64],[588,70],[39,72],[554,48],[15,90]]){
  const z=(y-(235+pos%61-height))/height;
  if(z>0&&z<1.16 && Math.abs(x-pos)<(z>1?2:height*(.02+.185*z)*(.5+.5*((z*6)%1))))l=.06+z*.6;
 }
 return Math.max(.01,Math.min(1000,l));
}
const m1=2610/16384,m2=2523/32,c1=3424/4096,c2=2413/128,c3=2392/128;
function pq(l){const x=(l/10000)**m1;return ((c1+c2*x)/(1+c3*x))**m2}
function nits(n){const u=Math.max(0,n)**(1/m2);return 10000*(Math.max(u-c1,0)/(c2-c3*u))**(1/m1)}
function map(l,peak=100){
 if(peak>=1000)return Math.min(l,peak);
 const knee=peak*.55;
 return l<=knee?l:knee+(peak-knee)*(1-Math.exp(-(l-knee)/(peak-knee)));
}

// PQ 和 SDR 在同一个场景亮度函数上分两路采样。色度均取中心值。
const N=W*H;
const hd=fs.openSync("pq.yuv","w"),sd=fs.openSync("sdr.yuv","w");
const raw=new Float32Array(N*4),base=new Uint8Array(N*3);
let maxFALL=0;
for(let frame=0;frame<48;frame++){
 const p=new Uint16Array(N*3/2).fill(512),s=p.slice();let total=0;
 for(let i=0;i<N;i++){
 const l=light(i%W,Math.floor(i/W),Math.sin(frame*Math.PI/24));
 const code=Math.round(64+pq(l)*876);
 total+=nits((code-64)/876);
 p[i]=code;s[i]=Math.round(64+876*(map(l)/100)**(1/2.4));
 if(frame===0){
 let val=map(l)/100;
 let v=Math.round(255*(val<=.0031308?12.92*val:1.055*val**(1/2.4)-.055));
 for(let k=0;k<3;k++){raw[4*i+k]=l/100;base[3*i+k]=v}
 raw[4*i+3]=1;
 }
 }
 fs.writeSync(hd,p);fs.writeSync(sd,s);
 maxFALL=Math.max(maxFALL,total/N);
}
fs.closeSync(hd);fs.closeSync(sd);
fs.writeFileSync('base.rgb',base);fs.writeFileSync('linear.f32',raw);

// 输入和输出都明确指定标记。母版参数仅用作格式示例。
const cli=(...args)=>run(ff,['-loglevel','error','-y',...args],{stdio:'inherit'});
cli('-f','rawvideo','-pix_fmt','rgb24','-s','640x360','-i','base.rgb','-frames:v','1','-c:v','mjpeg','-pix_fmt','yuvj420p','-q:v','1','base.jpg');
const input=(source)=>[...tags(source==='pq'),'-f','rawvideo','-s','640x360','-pix_fmt','yuv420p10le','-framerate','24','-i',source+'.yuv'];
const tags=p=>['-color_range','tv','-color_primaries',p?'bt2020':'bt709','-color_trc',p?'smpte2084':'bt709','-colorspace',p?'bt2020nc':'bt709'];
const maxCLL=Math.round(nits((Math.round(64+pq(1000)*876)-64)/876));
console.log({maxCLL,maxFALL},patches.map(x=>[x,Math.round(64+876*pq(x))]));
cli(...input('pq'),'-frames:v','1','-c:v','libaom-av1','-cpu-used','6','-crf','0','-still-picture','1',...tags(true),folder+'/lake-pq.avif');
for(let p of [true,false]){
 let extra=p?':hdr10=1:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,50):max-cll='+maxCLL+','+Math.round(maxFALL):'';
 cli(...input(p?'pq':'sdr'),'-c:v','libx265','-preset','fast','-x265-params','pools=2:log-level=error:keyint=24:repeat-headers=1:qp=6'+extra,'-tag:v','hev1',...tags(p),'-movflags','+faststart+write_colr',folder+(p?'/lake-pq.mp4':'/lake-sdr.mp4'));
}




// HLG 用 PQ 解码后的中性灰反求相对场景光。假设理想黑、1000 nit、系统伽马 1.2。
{
const dir=folder,data=fs.readFileSync('pq.yuv');
const a=.17883277,b=1-4*a,c=.5-a*Math.log(4*a);
const hlg=E=>E<=1/12?Math.sqrt(3*E):a*Math.log(12*E-b)+c;
let lut=Array.from({length:1024},(_,i)=>Math.round(64+876*hlg(Math.min(1,nits((i-64)/876)/1000)**(1/1.2))));
for(let f=0;f<48;f++)for(let i=0;i<W*H;i++){let at=f*W*H*3+i*2;data.writeUInt16LE(lut[data.readUInt16LE(at)],at)}
fs.writeFileSync('hlg.yuv',data);
const tags=['-color_range','tv','-color_primaries','bt2020','-color_trc','arib-std-b67','-colorspace','bt2020nc'];
run(ff,['-loglevel','error','-y',...tags,'-f','rawvideo','-s','640x360','-pix_fmt','yuv420p10le','-framerate','24','-i','hlg.yuv','-c:v','libx265','-preset','fast','-x265-params','pools=2:log-level=error:keyint=24:repeat-headers=1:qp=6','-tag:v','hev1',...tags,'-movflags','+faststart+write_colr',dir+'/lake-hlg.mp4'],{stdio:'inherit'});




}
// 可选的双层 JPEG 需要另装对应版本的 WASM 包。
if(process.argv.includes('--jpeg')){
 const {default:factory}=await import('open-ultrahdr-wasm');
 const wasm=new URL('./node_modules/open-ultrahdr-wasm/pkg/open_ultrahdr.wasm',import.meta.url);
 const uh=await factory({wasmBinary:new Uint8Array(fs.readFileSync(wasm))});
const hdr=new Float32Array(new Uint8Array(fs.readFileSync('linear.f32')).buffer);
const raw=uh.encodeUltraHdr(new Uint8Array(fs.readFileSync('base.jpg')),hdr.filter((v,i)=>i%4!==3),{...uh.createHighQualityOptions(),gainMapScale:4});
console.log(uh.probeUltraHdr(raw),uh.getMetadata(raw));
fs.writeFileSync(folder+'/lake-ultra.jpg',raw);
fs.writeFileSync('gain.json',JSON.stringify(uh.getMetadata(raw)));



}
for(const file of ['base.rgb','base.jpg','linear.f32','pq.yuv','sdr.yuv','hlg.yuv']) fs.unlinkSync(join(folder,file));
