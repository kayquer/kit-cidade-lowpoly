import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { Quaternion, Vector3 } from 'three'

// Keep Blender's meshes and materials byte-for-byte. Append keyframes to BIN.
function animate(file) {
  const end = 20 + file.readUInt32LE(12)
  const doc = JSON.parse(file.toString('utf8', 20, end))
  const chunks = [file.subarray(end + 8)]
  const clip = {name:'Ciclo', channels:[], samplers:[]}
  function floats(values, type, bounds = {}) {
    const data = Buffer.alloc(values.length * 4)
    values.forEach((v,i) => data.writeFloatLE(v,i*4))
    const bufferView = doc.bufferViews.push({
      buffer:0, byteOffset:chunks.reduce((n,b)=>n+b.length,0),
      byteLength:data.length
    }) - 1
    chunks.push(data)
    return doc.accessors.push({bufferView, componentType:5126, count:values.length/(type==='SCALAR'?1:4), type, ...bounds}) - 1
  }
  doc.nodes.forEach((part,node) => {
    if (!/^(pas|gira)_\d/.test(part.name)) return
    const rotor = part.name.startsWith('pas')
    const axis = rotor ? new Vector3(0,0,1) : new Vector3(0,1,0)
    const base = new Quaternion(...(part.rotation ?? [0,0,0,1])).normalize()
    const duration = doc.nodes.some(n=>/^gira_/.test(n.name)) ? 16 : 4
    const turns = rotor ? duration/2 : 2
    const steps = Array.from({length:4*turns+1}, (_,i)=>i/(4*turns))
    const input = floats(steps.map(t=>t*duration),'SCALAR',{min:[0],max:[duration]})
    // Even turn counts keep the quaternion continuous across the loop boundary.
    const output = floats(steps.flatMap(t=>base.clone().multiply(
      new Quaternion().setFromAxisAngle(axis,2*turns*Math.PI*t)).toArray()),'VEC4')
    clip.channels.push({sampler:clip.samplers.length,target:{node,path:'rotation'}})
    clip.samplers.push({input,output})
  })
  if (!clip.channels.length) return
  doc.animations = [clip]
  const bin = Buffer.concat(chunks)
  doc.buffers[0].byteLength = bin.length
  const json = Buffer.from(JSON.stringify(doc))
  const padded = Buffer.alloc(Math.ceil(json.length/4)*4,32)
  json.copy(padded)
  const result = Buffer.concat([file.subarray(0,20),padded,file.subarray(end,end+8),bin])
  result.writeUInt32LE(result.length,8)
  result.writeUInt32LE(padded.length,12)
  result.writeUInt32LE(bin.length,20+padded.length)
  return result
}

const ids = []
for (const id of Object.keys(JSON.parse(readFileSync('models/catalogo.json')))) {
  const bytes = animate(readFileSync('models/'+id+'.glb'))
  if (!bytes) continue
  const path = 'animated/'+id+'.glb'
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,bytes)
  ids.push(id)
}
writeFileSync('animated/index.json',JSON.stringify(ids,null,2)+'\n')
console.log(ids.length,'modelos animados')
