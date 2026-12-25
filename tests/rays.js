import assert from 'node:assert/strict'
import * as T from 'three'
import {buildRays} from '../lab/rays.js'

// The shutter must use current world transforms, including deformation, and skip hidden pieces.
const root=new T.Group()
const box=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
box.position.set(2,1,0)
root.position.z=4
root.add(box)
const hidden=box.clone()
hidden.visible=false
root.add(hidden)
const g=new T.BufferGeometry()
g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,0,1],3))
g.morphAttributes.position=[new T.Float32BufferAttribute([0,6,0,1,6,0,0,6,1],3)]
const wave=new T.Mesh(g,box.material)
wave.morphTargetInfluences[0]=.5
root.add(wave)
const {tree,faces,count}=buildRays([root],64)
assert.equal(count,13)
const nodes=tree.image.data,vertices=faces.image.data
assert.deepEqual([...nodes.slice(0,3)],[0,.5,3.5])
assert.deepEqual([...nodes.slice(4,7)],[2.5,3,5])
const seen=new Set()
for(let i=0;i<nodes[3];i++){
  const k=i*8,code=nodes[k+7]
  assert.ok(nodes[k+3]>i&&nodes[k+3]<=nodes[3])
  if(!code)continue
  for(let j=0;j<code%5;j++){
    const triangle=Math.floor(code/5)+j
    seen.add(triangle)
    for(let v=0;v<3;v++)for(let axis=0;axis<3;axis++){
      const p=vertices[triangle*12+v*4+axis]
      assert.ok(nodes[k+axis]<=p&&p<=nodes[k+4+axis])
    }
  }
}
assert.equal(seen.size,count)
assert.throws(()=>buildRays([root],4),/limite/)
console.log('BVH validada com transformações, malha animada e limite de memória')
