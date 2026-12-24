import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {AnimationMixer,Box3,Vector3} from 'three'

const loader = new GLTFLoader()
const variants = JSON.parse(readFileSync('variants/index.json'))
assert.deepEqual(Object.keys(variants),Object.keys(JSON.parse(readFileSync('models/catalogo.json'))))
let files = 0, clips = 0, textures = 0, flags = 0, belts = 0
const green = new Set(), water = new Set()
let surfaces = 0
function verifySurface(mesh,id){
  const geometry = mesh.geometry
  const pos = geometry.attributes.position
  const shapes = geometry.morphAttributes.position
  const normals = geometry.morphAttributes.normal
  assert.equal(shapes.length,8,id)
  assert.equal(normals.length,8,id)
  assert.ok(mesh.material.name.startsWith('liquido_'),id)
  const edges = new Map()
  const idx = geometry.index.array
  for(let i=0;i<idx.length;i++){
    const a = idx[i], b = idx[i%3===2 ? i-2 : i+1]
    const edge = Math.min(a,b)*pos.count+Math.max(a,b)
    edges.set(edge,(edges.get(edge)||0)+1)
  }
  const pinned = new Set()
  for(const [edge,n] of edges) if(n===1){
    pinned.add(Math.floor(edge/pos.count))
    pinned.add(edge%pos.count)
  }
  let peak = 0
  for(let k=0;k<8;k++){
    for(let i=0;i<pos.count;i++){
      const offset = new Vector3().fromBufferAttribute(shapes[k],i)
      const normal = new Vector3().fromBufferAttribute(geometry.attributes.normal,i)
      normal.add(new Vector3().fromBufferAttribute(normals[k],i))
      assert.ok(Math.abs(normal.length()-1)<.001,id)
      peak = Math.max(peak,offset.length())
      if(pinned.has(i)) assert.ok(offset.length()<1e-6,id+' moving edge')
    }
  }
  assert.ok(peak>.0001 && peak<=.042,id+' '+peak)
  water.add(id)
  surfaces++
}
for(const [id,entry] of Object.entries(variants)){
  const original = readFileSync('models/'+id+'.glb')
  const base = (await loader.parseAsync(Uint8Array.from(original).buffer,'')).scene
  const bounds = new Box3().setFromObject(base)
  for(const [style,info] of Object.entries(entry)){
    files++
    const file = readFileSync('variants/'+style+'/'+id+'.glb')
    assert.equal(file.readUInt32LE(8),file.length,id)
    assert.deepEqual([...info.motion].sort(),[...entry.detail.motion].sort(),id)
    const end = 20+file.readUInt32LE(12)
    const doc = JSON.parse(file.toString('utf8',20,end))
    assert.equal(doc.buffers[0].byteLength,file.length-end-8,id)
    if(style==='pbr'){
      assert.ok(doc.images.length,id)
      assert.ok(doc.materials.some(m=>m.normalTexture),id)
      for(const image of doc.images){
        const view = doc.bufferViews[image.bufferView]
        const start = end+8+view.byteOffset
        const png = file.subarray(start,start+view.byteLength)
        assert.equal(png.toString('ascii',1,4),'PNG',id)
        const pixels = inflateSync(png.subarray(41,41+png.readUInt32BE(33)))
        const normal = image.name.endsWith('-normal')
        assert.equal(pixels.length,128*(png[25]===2?385:129))
        if(normal){
          for(let i=1;i<pixels.length;i+=385*4){
            const length = Math.hypot(...Array.from(pixels.subarray(i,i+3),v=>v/127.5-1))
            assert.ok(Math.abs(length-1)<.01,id)
          }
        }
        textures++
      }
      // Test geometry in Node without a DOM. Browser tests exercise actual textures.
      for(const m of doc.materials){
        delete m.pbrMetallicRoughness.baseColorTexture
        delete m.normalTexture
      }
      file.fill(32,20,end)
      file.write(JSON.stringify(doc),20)
    }
    const {scene,animations} = await loader.parseAsync(Uint8Array.from(file).buffer,'')
    const size = new Box3().setFromObject(scene)
    const delta = Math.max(size.min.distanceTo(bounds.min),size.max.distanceTo(bounds.max))
    assert.ok(delta<.15*bounds.getSize(new Vector3()).length(),id+' '+style+' '+delta)
    let triangles = 0
    scene.traverse(o=>{
      if(!o.isMesh) return
      if(style==='pbr') assert.ok(o.geometry.attributes.uv,id)
      triangles += o.geometry.index.count/3
    })
    assert.equal(triangles,info.tris,id)
    assert.equal(animations.length,Number(entry.detail.motion.length>0),id)
    for(const clip of animations){
      clips++
      const mixer = new AnimationMixer(scene)
      mixer.clipAction(clip).play()
      const boundsOf = node=>new Box3().setFromObject(node)
      const targets = clip.tracks.map(t=>scene.getObjectByName(t.name.split('.')[0]))
      const lines = new Set()
      for(const obj of scene.children){
        if(obj.name.startsWith('agua_')){
          verifySurface(obj,id)
          assert.ok(clip.tracks.some(t=>t.name===obj.name+'.morphTargetInfluences'),id)
        }
        if(obj.name.startsWith('bandeira_')){
          flags++
          let pinned = 0, moving = 0
          obj.traverse(mesh=>{
            if(!mesh.isMesh) return
            const g = mesh.geometry
            const shapes = g.morphAttributes.position
            assert.equal(shapes.length,8,id)
            for(let i=0;i<g.attributes.position.count;i++){
              if(Math.abs(g.attributes.position.getZ(i))<1e-6){
                pinned++
                for(const shape of shapes) assert.ok(new Vector3().fromBufferAttribute(shape,i).length()<1e-6,id)
              }else if(shapes.some(shape=>Math.abs(shape.getX(i))>.005)) moving++
            }
          })
          assert.ok(pinned>=6 && moving>12,id)
          if(style==='pbr'){
            assert.ok(doc.images.some(i=>i.name==='tecido'),id)
            assert.ok(doc.images.some(i=>i.name==='tecido-normal'),id)
          }
        }
        if(obj.name.startsWith('esteira_')){
          lines.add(obj.name.split('_').slice(0,4).join('_'))
          const tracks = clip.tracks.filter(t=>t.name.startsWith(obj.name+'.'))
          const pos = tracks.find(t=>t.name.endsWith('.position')).values
          const scale = tracks.find(t=>t.name.endsWith('.scale')).values
          let travelled = 0
          for(let i=3;i<pos.length;i+=3){
            const delta = new Vector3().fromArray(pos,i).distanceTo(new Vector3().fromArray(pos,i-3))
            if(delta>.1) assert.ok(scale[i]<.001 && scale[i-3]<.001,id)
            else travelled += delta
          }
          assert.ok(travelled>.25,id)
        }
        if(/^(vento|folhagem)_/.test(obj.name)){
          green.add(id)
          assert.ok(clip.tracks.some(t=>t.name===obj.name+'.quaternion'),id)
        }
      }
      belts += lines.size
      const before = targets.map(boundsOf)
      mixer.setTime(clip.duration/2)
      scene.updateMatrixWorld(true)
      targets.forEach((node,i)=>{
        const after = boundsOf(node)
        if(node.name.startsWith('cancela_')){
          assert.ok(after.max.y-before[i].max.y>.36,id)
        }
        if(node.name.startsWith('porta_')){
          assert.ok(Math.abs(node.position.x)>.2,id)
        }
        if(node.name.startsWith('persiana_')){
          assert.ok(Math.abs(after.max.y-before[i].max.y)<.001,id)
          assert.ok(node.scale.y>0 && node.scale.y<1,id)
        }
      })
      for(const track of clip.tracks){
        assert.ok(scene.getObjectByName(track.name.split('.')[0]),id)
        const width = track.getValueSize()
        const first = track.values.slice(0,width)
        assert.ok(track.values.some((v,i)=>Math.abs(v-first[i%width])>.001),id)
        assert.ok(track.values.slice(-width).every((v,i)=>Math.abs(v-first[i])<.0001),id)
      }
    }
  }
}
assert.equal(water.size,44)
for(const id of ['comercial/loja_esquina','veiculos/carro_eletrico','agua/centro_controle_perdas','publicos/hospital']){
  assert.ok(!water.has(id))
}
console.log(water.size,'modelos com água,',surfaces/3,'superfícies por estilo')
assert.equal(flags,5*3)
assert.equal(belts,10*3)
console.log(green.size,'modelos com vento,',flags/3,'bandeiras e',belts/3,'esteiras por estilo')
console.log(files,'variantes,',clips,'clipes e',textures,'texturas validados')
