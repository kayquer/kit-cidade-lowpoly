import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {AnimationMixer,Box3} from 'three'

const catalog = JSON.parse(readFileSync('models/catalogo.json'))
const ids = JSON.parse(readFileSync('animated/index.json'))
const loader = new GLTFLoader()
async function load(file){
  const bytes = readFileSync(file)
  assert.ok(bytes.length<=150*1024,file)
  return loader.parseAsync(Uint8Array.from(bytes).buffer,'')
}
const found = []
for(const [id,item] of Object.entries(catalog)){
  assert.equal(id,item.categoria+'/'+item.id)
  assert.ok(statSync('previews/'+id+'.jpg').size)
  const {scene,parser} = await load('models/'+id+'.glb')
  assert.ok(!new Box3().setFromObject(scene).isEmpty(),id)
  let parts = 0, tris = 0
  scene.traverse(o=>{
    if(parser.associations.get(o)?.nodes != null && /^(pas|gira)_/.test(o.name)) parts++
    if(o.isMesh) tris += (o.geometry.index ?? o.geometry.attributes.position).count/3
  })
  assert.equal(tris,item.tris,id)
  assert.ok(tris<=1500)
  if(!parts) continue
  found.push(id)
  const gltf = await load('animated/'+id+'.glb')
  const clip = gltf.animations[0]
  assert.equal(clip.tracks.length,parts)
  const mixer = new AnimationMixer(gltf.scene)
  mixer.clipAction(clip).play()
  mixer.update(.25)
  for(const track of clip.tracks){
    const name = track.name.split('.')[0]
    const a = scene.getObjectByName(name), b = gltf.scene.getObjectByName(name)
    assert.ok(a.position.equals(b.position))
    assert.ok(a.quaternion.angleTo(b.quaternion)>.01)
    assert.equal(track.times.at(-1),clip.duration)
    assert.ok(a.quaternion.angleTo(a.quaternion.clone().fromArray(track.values,track.values.length-4))<.001)
  }
}
assert.deepEqual(ids,found)
console.log(Object.keys(catalog).length,'originais e',found.length,'animações validados')
