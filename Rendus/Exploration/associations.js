/* Analogies de formes et de matières. Les textes ne participent au score d'idée
   que comme préférence de diversité lorsque « Varier les sujets » est activé. */
const Associations = (() => {
  const {images,classer,normal}=Recherche;
  const raw=window.ECHOS_PHOTOS||{};
  function decode(s){return Uint8Array.from(atob(s),x=>x.charCodeAt(0));}
  function unit(values){
    const norm=Math.sqrt(values.reduce((a,x)=>a+x*x,0))||1;
    return Float32Array.from(values,x=>x/norm);
  }
  function dot(a,b){let v=0;for(let i=0;i<a.length;i++)v+=a[i]*b[i];return v;}
  function compter(v){let n=0;while(v){v&=v-1;n++;}return n;}
  const idx=images.map(p=>{
    const row=raw[p.f.numero];if(!row)return null;
    const m=new Int8Array(decode(row[1]).buffer),c=decode(row[2]);
    return {texture:unit(new Int8Array(decode(row[0]).buffer)), formes:[0,1,2,3].map(i=>unit(m.subarray(i*64,i*64+64))),
      boxes:[0,1,2].map(i=>Array.from(c.subarray(i*4,i*4+4),x=>x/255)),
      palette:unit(decode(row[3])),mood:new Set(p.f.mood.map(normal)),secteur:p.f.secteur.map(normal).filter(x=>x!=='indetermine')};
  });
  function match(a,b,region){
    const forme=dot(a.formes[0],b.formes[0]);
    const texture=dot(a.texture,b.texture);
    let max=-1,zone=0,somme=0;
    const retour=[-1,-1,-1];
    const parts=region>=0?[region+1]:[1,2,3];
    for(const i of parts){
      let proche=-1;
      for(let j=1;j<=3;j++){
        const s=dot(a.formes[i],b.formes[j]);proche=Math.max(proche,s);
        retour[j-1]=Math.max(retour[j-1],s);
        if(s>max){max=s;zone=j-1;}
      }
      somme+=proche;
    }
    const local=region>=0?max:.48*max+.26*somme/3+.26*(retour[0]+retour[1]+retour[2])/3;
    const score=region>=0 ? .86*local+.09*forme+.05*texture : .53*local+.30*forme+.17*texture;
    const raison=region>=0?'Écho du détail choisi':texture>Math.max(forme,local)+.06?'Matières proches':forme>=local-.035?'Formes d’ensemble proches':'Écho de motif';
    return {score,raison,zone};
  }
  function chevauche(a,b){let n=0;for(const x of a)if(b.has(x))n++;return n/Math.max(1,a.size+b.size-n);}
  function explorer(p,mode,varier,region,limite=24){
    const a=idx[p.i];
    if(!a||mode==='layout')return classer(p,mode,limite).map(photo=>({photo,raison:''}));
    const ordre=new Map(mode==='mood'?classer(p,'mood',180).map((q,i)=>[q.i,1-i/180]):[]);
    const rows=[];
    for(const q of images){
      const b=idx[q.i];if(q.i===p.i||!b)continue;
      let s,raison;
      if(mode==='mood'){
        const pal=dot(a.palette,b.palette);
        s=.47*pal+.28*chevauche(a.mood,b.mood)+.17*(ordre.get(q.i)||0)+.08*dot(a.texture,b.texture);
        raison=pal>.83?'Palette et valeurs proches':'Ambiance voisine';
      }else{
        const m=match(a,b,region);s=m.score;raison=m.raison;
        if(varier){
          const memes=p.motifs&q.motifs, tous=p.motifs|q.motifs;
          s-=.14*compter(memes)/Math.max(1,compter(tous));
          if(a.secteur.length&&b.secteur.length&&!a.secteur.some(x=>b.secteur.includes(x)))s+=.035;
        }
      }
      rows.push({photo:q,score:s,raison,b,penalite:0});
    }
    rows.sort((a,b)=>b.score-a.score||a.photo.i-b.photo.i);
    const pool=rows.slice(0,120),choix=[];
    while(choix.length<limite&&pool.length){
      let meilleur=0;
      for(let j=1;j<pool.length;j++)if(pool[j].score-pool[j].penalite>pool[meilleur].score-pool[meilleur].penalite)meilleur=j;
      const elu=pool.splice(meilleur,1)[0];choix.push({photo:elu.photo,raison:elu.raison});
      for(const row of pool){
        const sim=dot(elu.b.formes[0],row.b.formes[0]);
        const serie=elu.photo.motifs && elu.photo.motifs===row.photo.motifs;
        row.penalite=Math.max(row.penalite,.66*Math.max(0,sim-.65)+(varier&&serie ? .05 : 0));
      }
    }
    return choix;
  }
  return {explorer,regions:p=>idx[p.i]?.boxes||[]};
})();
