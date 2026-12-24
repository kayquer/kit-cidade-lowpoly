import {Vector3} from 'three'

// Peak displacement in kit units and complete wave cycles per four seconds.
const profiles = {
  rio:[.018,2], mar:[.041,2], piscina:[.004,1], tanque:[.003,1],
  lago:[.012,1], queda:[.021,4]
}

function read(doc,bin,index){
  const a = doc.accessors[index], view = doc.bufferViews[a.bufferView]
  const type = {5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
  const size = a.type==='VEC3'?3:1
  if(view.byteStride && view.byteStride!==size*type.BYTES_PER_ELEMENT) throw Error('Interleaved water mesh')
  return new type(bin.buffer,bin.byteOffset+(view.byteOffset||0)+(a.byteOffset||0),a.count*size)
}

// An edge with a single incident triangle belongs to the rim. Weld by position
// before counting so UV seams and split normals cannot pin an interior wave.
function rim(points,indices){
  const keys = points.map(p=>p.toArray().map(x=>Math.round(x*1e5)).join(','))
  const pairs = new Map()
  for(let i=0;i<indices.length;i++){
    const a = keys[indices[i]], b = keys[indices[i%3===2?i-2:i+1]]
    const edge = a<b?a+'|'+b:b+'|'+a
    pairs.set(edge,(pairs.get(edge)||0)+1)
  }
  const fixed = new Set()
  for(const [edge,count] of pairs) if(count===1) edge.split('|').forEach(k=>fixed.add(k))
  return keys.map(k=>fixed.has(k))
}

export function waves(doc,bin,part,duration,accessor,track){
  const profile = part.name.split('_')[1]
  const [height,cycles] = profiles[profile]
  const mesh = doc.meshes[part.mesh]
  const frames = 8, tau = Math.PI*2
  for(const p of mesh.primitives){
    const indices = read(doc,bin,p.indices)
    const positions = read(doc,bin,p.attributes.POSITION)
    const normals = read(doc,bin,p.attributes.NORMAL)
    const points = Array.from({length:positions.length/3},(_,i)=>new Vector3().fromArray(positions,3*i))
    const fixed = rim(points,indices)
    const bounds = doc.accessors[p.attributes.POSITION]
    const span = Math.max(...bounds.max.map((v,i)=>v-bounds.min[i]))
    const amplitude = Math.min(height,span*.013)
    const frequency = tau*2.2/Math.min(2,span)
    p.targets = []
    for(let frame=0;frame<frames;frame++){
      const t = tau*frame/frames
      const offsets = [], surface = [], gradients = []
      const min = new Vector3(Infinity,Infinity,Infinity), max = min.clone().negate()
      points.forEach((v,i)=>{
        const a = (v.z+.28*v.x)*frequency-t
        const b = (.8*v.x-.56*v.z)*frequency*1.38-2*t
        const h = fixed[i]?0:amplitude*(.7*Math.sin(a)+.3*Math.sin(b))
        const offset = new Vector3().fromArray(normals,3*i).multiplyScalar(h)
        offsets.push(...offset.toArray())
        min.min(offset)
        max.max(offset)
        surface.push(v.clone().add(offset))
        gradients.push(new Vector3())
      })
      for(let j=0;j<indices.length;j+=3){
        const a=indices[j],b=indices[j+1],c=indices[j+2]
        const n = surface[b].clone().sub(surface[a]).cross(surface[c].clone().sub(surface[a]))
        for(const i of [a,b,c]) gradients[i].add(n)
      }
      const slopes = gradients.flatMap((n,i)=>n.normalize().sub(new Vector3().fromArray(normals,3*i)).toArray())
      p.targets.push({
        POSITION:accessor(offsets,'VEC3',{min:min.toArray(),max:max.toArray()}),
        NORMAL:accessor(slopes,'VEC3')
      })
    }
  }
  const times=[], weights=[]
  const fps = frames*cycles/4
  for(let i=0;i<=duration*fps;i++){
    times.push(i/fps)
    for(let j=0;j<frames;j++) weights.push(Number(j===i%frames))
  }
  mesh.weights = weights.slice(0,frames)
  track('weights',times,weights,'SCALAR')
}
