/* Même projection et même descripteur spatial que l'indexeur Python. */
const Visuel = (() => {
  let moteur;
  function charger(src){
    return new Promise((ok,ko)=>{
      const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>ko(new Error('Composant visuel introuvable.'));document.head.append(s);
    });
  }
  async function ouvrirMoteur(){
    if(!moteur){
      moteur=(async()=>{
        await Promise.all([charger('interface/vision/onnx.min.js'),charger('interface/vision/squeezenet.js')]);
        const session=new onnx.InferenceSession({backendHint:'cpu'});
        const modele=Uint8Array.from(atob(window.MODELE_VISUEL),c=>c.charCodeAt(0));
        await session.loadModel(modele.buffer);
        return session;
      })().catch(e=>{moteur=null;throw e;});
    }
    return moteur;
  }
  function structure(pixels){
    const g=new Float32Array(1024),ton=new Float32Array(64),hist=new Float32Array(64);
    for(let y=0;y<160;y++)for(let x=0;x<160;x++){
      const i=(y*160+x)*4;
      g[(y/5|0)*32+(x/5|0)]+=(pixels[i]+pixels[i+1]+pixels[i+2])/(255*3*25);
    }
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      const i=y*32+x;
      ton[(y>>2)*8+(x>>2)]+=g[i]/16;
      const gx=(g[y*32+Math.min(x+1,31)]-g[y*32+Math.max(0,x-1)])/(x===0||x===31?1:2);
      const gy=(g[Math.min(y+1,31)*32+x]-g[Math.max(0,y-1)*32+x])/(y===0||y===31?1:2);
      const dir=Math.floor((Math.atan2(gy,gx)/Math.PI*4+4.5)%4);
      hist[((y>>3)*4+(x>>3))*4+dir]+=Math.hypot(gx,gy);
    }
    const mean=ton.reduce((s,v)=>s+v,0)/64;
    const sd=Math.max(.08,Math.sqrt(ton.reduce((s,v)=>s+(v-mean)**2,0)/64));
    const out=new Uint8ClampedArray(128);
    for(let i=0;i<64;i++){
      out[i]=Math.round(128+48*(ton[i]-mean)/sd);
      const j=i&~3;out[64+i]=Math.round(255*hist[i]/Math.max(.2,hist[j]+hist[j+1]+hist[j+2]+hist[j+3]));
    }
    return out;
  }
  async function empreinte(img){
    const session=await ouvrirMoteur(),canvas=document.createElement('canvas');
    canvas.width=canvas.height=160;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,160,160);
    ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,160,160);
    const pixels=ctx.getImageData(0,0,160,160).data, plan=160*160;
    const data=new Float32Array(plan*3),mean=[.485,.456,.406],sd=[.229,.224,.225];
    for(let i=0;i<plan;i++)for(let c=0;c<3;c++)data[c*plan+i]=(pixels[i*4+c]/255-mean[c])/sd[c];
    const result=await session.run([new onnx.Tensor(data,'float32',[1,3,160,160])]);
    const vec=Float32Array.from(result.values().next().value.data,v=>Math.sqrt(Math.max(0,v)));
    const n=Math.sqrt(vec.reduce((s,v)=>s+v*v,0))||1;
    const neural=Uint8ClampedArray.from(vec,v=>Math.round(512*v/n));
    return {neural,structure:structure(pixels),ratio:img.naturalWidth/img.naturalHeight,norme:Math.sqrt(neural.reduce((s,v)=>s+v*v,0))};
  }
  return {empreinte};
})();
