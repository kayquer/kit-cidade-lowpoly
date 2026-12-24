// The travel is encoded in millimetres by _movimento.py. Hide the return
// between discharge and pickup so no load ever traverses the plant backwards.
export function conveyor(part,duration,track){
  const [dx,dy,dz,i,n] = part.name.split('_').slice(1).map(v=>parseInt(v,10))
  const start = part.translation
  const frames = duration*24
  const positions = [], scales = [], times = []
  for(let frame=0;frame<=frames;frame++){
    const f = (frame+Math.round((i+.5)*96/n))%96
    const distance = Math.min(f,95)/95
    const size = Math.max(.0001,Math.min(1,f/4,(95-f)/4))
    positions.push(...[dx,dy,dz].map((v,k)=>start[k]+distance*v/1000))
    scales.push(size,size,size)
    times.push(frame/24)
  }
  part.translation = positions.slice(0,3)
  part.scale = scales.slice(0,3)
  track('translation',times,positions,'VEC3')
  track('scale',times,scales,'VEC3')
}

// Sample an anchored travelling wave. All primitives use the same coordinates,
// including the contrasting patches of the emblem. Normals follow the bends.
export function cloth(doc,bin,part,duration,accessor,track){
  const mesh = doc.meshes[part.mesh]
  const width = Math.max(...mesh.primitives.map(p=>-doc.accessors[p.attributes.POSITION].min[2]))
  const height = Math.max(...mesh.primitives.map(p=>doc.accessors[p.attributes.POSITION].max[1]))
  const count = 8
  const tau = 2*Math.PI
  const phase = Number.parseInt(part.name.split('_')[1],10)*1.7
  function offset(a,stride,i){
    const view = doc.bufferViews[a.bufferView]
    return (view.byteOffset??0)+(a.byteOffset??0)+i*(view.byteStride??stride)
  }
  for(const p of mesh.primitives){
    doc.materials[p.material].doubleSided = true
    const pos = doc.accessors[p.attributes.POSITION]
    const uv = doc.accessors[p.attributes.TEXCOORD_0]
    p.targets = []
    for(let step=0;step<count;step++){
      const deltas = [], normals = []
      const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity]
      const time = tau*step/count
      for(let i=0;i<pos.count;i++){
        const base = offset(pos,12,i)
        const u = -bin.readFloatLE(base+8)/width, v = bin.readFloatLE(base+4)/height
        if(uv && step===0){
          const at = offset(uv,8,i)
          bin.writeFloatLE(u,at)
          bin.writeFloatLE(1-v,at+4)
        }
        const a = 5.6*u+.48*v-time+phase
        const b = 10*u-.8*v-2*time+phase
        const wave = .084*Math.sin(a)+.016*Math.sin(b)
        const displacement = [width*u*wave, height*u*(-.092+.04*Math.cos(a)),width*u*u*.055]
        deltas.push(...displacement)
        displacement.forEach((x,k)=>{min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x)})
        const du = wave+u*(.4704*Math.cos(a)+.16*Math.cos(b))
        const dv = width/height*u*(.04032*Math.cos(a)-.0128*Math.cos(b))
        const length = Math.hypot(1,du,dv)
        normals.push(1/length-1,-dv/length,du/length)
      }
      p.targets.push({POSITION:accessor(deltas,'VEC3',{min,max}),NORMAL:accessor(normals,'VEC3')})
    }
  }
  const times = [], weights = []
  for(let i=0;i<=duration*count/2;i++){
    times.push(i*2/count)
    for(let j=0;j<count;j++) weights.push(Number(j===i%count))
  }
  mesh.weights = weights.slice(0,count)
  track('weights',times,weights,'SCALAR')
}
