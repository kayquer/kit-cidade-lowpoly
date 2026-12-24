import {waves} from './waves.js'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {Quaternion,Vector3} from 'three'
import {cloth,conveyor} from './motion.js'
import {surfaces,addNormals} from './surfaces.js'

function prepare(path,id,pbr){
  const file = readFileSync(path)
  const end = 20+file.readUInt32LE(12)
  const doc = JSON.parse(file.toString('utf8',20,end))
  const chunks = [file.subarray(end+8)]
  let offset = chunks[0].length
  function append(bytes){
    const index = doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length})-1
    const padding = (4-bytes.length%4)%4
    chunks.push(bytes,Buffer.alloc(padding))
    offset += bytes.length+padding
    return index
  }
  function accessor(values,type,bounds={}){
    const bytes = Buffer.alloc(4*values.length)
    values.forEach((v,i)=>bytes.writeFloatLE(v,4*i))
    const count = values.length/({SCALAR:1,VEC3:3,VEC4:4}[type])
    return doc.accessors.push({bufferView:append(bytes),componentType:5126,count,type,...bounds})-1
  }
  const clip = {name:'Ciclo',channels:[],samplers:[]}
  const kindsByPath = {
    translation:['onda','porta','boia'],
    scale:['persiana'],
    rotation:['roda','vento','folhagem','barco','pas','gira','cancela','balanco']
  }
  const duration = doc.nodes.some(n=>n.name.startsWith('gira_')) ? 16 :
    doc.nodes.some(n=>/^(persiana|cancela|porta)_/.test(n.name)) ? 8 : 4
  const kinds = new Set()
  doc.nodes.forEach((part,node)=>{
    const kind = part.name.split('_')[0]
    const path = Object.keys(kindsByPath).find(k=>kindsByPath[k].includes(kind))
    if(!path && !['bandeira','esteira','agua'].includes(kind)) return
    kinds.add(kind)
    if(doc.animations) return
    function track(target,times,values,type){
      const input = accessor(times,'SCALAR',{min:[0],max:[duration]})
      const output = accessor(values,type)
      clip.channels.push({sampler:clip.samplers.length,target:{node,path:target}})
      clip.samplers.push({input,output})
    }
    if(kind==='agua') return waves(doc,chunks[0],part,duration,accessor,track)
    if(kind==='esteira') return conveyor(part,duration,track)
    if(kind==='bandeira') return cloth(doc,chunks[0],part,duration,accessor,track)
    const steps = Array.from({length:duration*12+1},(_,i)=>i/12)
    const values = steps.flatMap(t=>{
      const phase = t*Math.PI/2
      const sway = Math.sin(phase)+.22*Math.sin(3*phase)
      const index = parseInt(part.name.split('_')[1],10) || 0
      // Dwell at both ends of the travel, with zero velocity at each stop.
      const cycle = t/duration
      const open = .5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,2-5*Math.abs(cycle-.5))))
      if(kind==='persiana'){
        const drop = .5+.5*Math.cos(2*Math.PI*cycle+index*1.7)
        return [1,.08+.78*drop,1]
      }
      if(path==='translation'){
        const pos = new Vector3(...(part.translation??[0,0,0]))
        if(kind==='onda') pos.z += (node%2?1:-1)*.11*Math.sin(phase)
        if(kind==='boia'){
          pos.x += .029*Math.sin(phase)
          pos.y += .003*Math.sin(2*phase)
          pos.z += .016*Math.sin(2*phase)
        }
        if(kind==='porta') pos.x += (part.name.startsWith('porta_esq')?1:-1)*.145*open
        return pos.toArray()
      }
      const heading = index*Math.PI/180
      const [px,,pz] = part.translation??[0,0,0]
      const wind = phase+px*1.1-pz*.54
      const gust = Math.sin(wind)+.28*Math.sin(wind*2+.5)+.12*Math.sin(phase*5+index)
      const lean = kind==='folhagem' ? .109 : .044
      const [x,y,z,angle] = {
        roda:[1,0,0,4*phase], vento:[.28,0,.96,lean*gust], folhagem:[.28,0,.96,lean*gust], barco:[0,0,1,.064*sway],
        cancela:[Math.sin(heading),0,Math.cos(heading),open*1.36],
        balanco:[1,0,0,.42*Math.sin(phase*2+index*Math.PI)],
        pas:[0,0,1,2*phase], gira:[0,1,0,phase/2]
      }[kind]
      return new Quaternion(...(part.rotation??[0,0,0,1])).normalize()
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(x,y,z),angle)).toArray()
    })
    track(path,steps,values,path==='rotation'?'VEC4':'VEC3')
  })
  if(clip.channels.length) doc.animations = [clip]
  if(pbr && !doc.images) surfaces(doc,append,id)
  if(pbr) addNormals(doc,append)
  if(chunks.length>1){
    doc.buffers[0].byteLength = offset
    const text = Buffer.from(JSON.stringify(doc))
    const json = Buffer.alloc(Math.ceil(text.length/4)*4,32)
    text.copy(json)
    const out = Buffer.concat([file.subarray(0,20),json,file.subarray(end,end+8),...chunks])
    out.writeUInt32LE(out.length,8)
    out.writeUInt32LE(json.length,12)
    out.writeUInt32LE(offset,20+json.length)
    writeFileSync(path,out)
  }
  const tris = doc.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+doc.accessors[p.indices].count/3,0)
  return {tris,kb:Math.round((28+Math.ceil(Buffer.byteLength(JSON.stringify(doc))/4)*4+offset)/102.4)/10,
    motion:[...kinds]}
}

const index = {}
for(const id of Object.keys(JSON.parse(readFileSync('models/catalogo.json')))){
  const entry = index[id] = {}
  for(const style of ['detail','pbr','motion']){
    const path = 'variants/'+style+'/'+id+'.glb'
    if(style==='motion' && !existsSync(path)) continue
    entry[style] = prepare(path,id,style==='pbr')
  }
}
writeFileSync('variants/index.json',JSON.stringify(index,null,2)+'\n')
