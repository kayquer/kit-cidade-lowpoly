export const width=9, height=7
export const grass='terreno/grama'
export const base=id=>[[id,0,100,0,0]]
export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export const xy=i=>[i%width,Math.floor(i/width)]
export const index=(x,z)=>x>=0 && x<width && z>=0 && z<height ? z*width+x : -1

export function footprint(mode,start,end,radius){
  const [a,b]=xy(start), [x,z]=xy(end)
  if(mode==='line'||mode==='road'){
    const path=[]
    for(let i=a;i!==x;i+=Math.sign(x-a)) path.push(index(i,b))
    for(let j=b;j!==z;j+=Math.sign(z-b)) path.push(index(x,j))
    return [...path,end]
  }
  if(mode==='area'||mode==='forest'){
    return Array.from({length:width*height},(_,i)=>i).filter(i=>{
      const [u,v]=xy(i)
      return mode==='forest'? Math.hypot(u-x,v-z)<=radius : (u-a)*(u-x)<=0 && (v-b)*(v-z)<=0
    })
  }
  return [end]
}

// Bits follow a positive quarter turn around Y, starting at -Z.
const directions=[[0,-1],[-1,0],[0,1],[1,0]]
const shapes={ponta:1,reta:5,curva:3,t:7,cruzamento:15}
const road=id=>/^ruas\/asfalto_(reta|curva|ponta|t|cruzamento|faixa_pedestre)$/.test(id)
export function connect(plan,changed){
  const targets=new Set(changed)
  for(const i of changed){
    const [x,z]=xy(i)
    for(const [u,v] of directions) targets.add(index(x+u,z+v))
  }
  for(const i of targets){
    if(i<0||!road(plan[i][0][0])) continue
    const [x,z]=xy(i)
    let mask=0
    directions.forEach(([u,v],bit)=>{
      if(road(plan[index(x+u,z+v)]?.[0][0])) mask|=1<<bit
    })
    if(!mask) continue
    for(const [shape,bits] of Object.entries(shapes)){
      for(let turn=0;turn<4;turn++){
        if((((bits<<turn)|(bits>>(4-turn)))&15)!==mask) continue
        const keep=shape==='reta' && plan[i][0][0].endsWith('faixa_pedestre')
        plan[i]=[[keep?plan[i][0][0]:'ruas/asfalto_'+shape,turn,100,0,0,...plan[i][0].slice(5)],...plan[i].slice(1)]
        break
      }
    }
  }
}

export function serialize(plan,initial,free,palette){
  const code=([[id,turn]])=>palette.indexOf(id)*4+turn
  if(plan.every((lot,i)=>same(lot,initial[i]) || free.includes(i) &&
    lot.length===1 && code(lot)<100 && same(lot[0].slice(2),[100,0,0]))){
    return free.map(i=>code(plan[i]).toString(36).padStart(2,'0')).join('')
  }
  const ids=[...new Set(plan.flatMap(lot=>lot.map(p=>p[0])))]
  const rows=plan.map(lot=>lot.map(([id,...params])=>[ids.indexOf(id),...params].map(n=>n.toString(36)).join('.')).join('~'))
  return 'v2='+ids.join(',')+'!'+rows.join('_')
}

export function parse(data,initial,free,palette){
  if(!data || data.length>16000) return
  const plan=initial.slice()
  if(!data.startsWith('v2=')){
    if(data.length!==free.length*2||!/^[0-9a-z]+$/.test(data)) return
    for(const [j,i] of free.entries()){
      const n=parseInt(data.slice(j*2,j*2+2),36)
      if(n>=100) return
      plan[i]=[[palette[Math.floor(n/4)],n%4,100,0,0]]
    }
    return plan
  }
  const parts=data.slice(3).split('!')
  if(parts.length!==2) return
  const ids=parts[0].split(','), rows=parts[1].split('_')
  if(ids.some(id=>!palette.includes(id))||rows.length!==plan.length) return
  for(const [i,row] of rows.entries()){
    const lot=[]
    for(const token of row.split('~')){
      const values=token.split('.')
      if(lot.length>=6||![5,6].includes(values.length)||values.some(s=>!/^-?[a-z0-9]{1,3}$/.test(s))) return
      const [k,r,s,x,z,finish=0]=values.map(v=>parseInt(v,36))
      if(finish<0||finish>4||!ids[k]||r<0||r>3||s<25||s>150||Math.abs(x)>90||Math.abs(z)>90) return
      lot.push(finish?[ids[k],r,s,x,z,finish]:[ids[k],r,s,x,z])
    }
    plan[i]=lot
  }
  return plan
}

// Fill gaps between pointer samples, even when the cursor crosses several lots per frame.
export function strokeCells(start,end){
  const [a,b]=xy(start), [x,z]=xy(end)
  const n=Math.max(Math.abs(x-a),Math.abs(z-b))
  if(!n) return [start]
  return Array.from({length:n+1},(_,k)=>index(Math.round(a+(x-a)*k/n),Math.round(b+(z-b)*k/n)))
}
