import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {route} from './route.js'

const $ = s=>document.querySelector(s)
const stage = $('#stage'), hint = $('#hint')
const scene = new T.Scene(), city = new T.Group()
const camera = new T.PerspectiveCamera(40,1,.05,180)
const renderer = new T.WebGLRenderer({antialias:true})
const canvas = renderer.domElement
stage.append(canvas)
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
renderer.shadowMap.enabled = true
const controls = new OrbitControls(camera,canvas)
controls.maxPolarAngle = 1.48
controls.minDistance = 3
controls.maxDistance = 60
const sky = new T.HemisphereLight(0xffffff,0xffebd1)
const sun = new T.DirectionalLight()
sun.castShadow = true
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias = .008
scene.add(city,sky,sun)
new ResizeObserver(()=>{
  camera.aspect = stage.clientWidth/stage.clientHeight
  camera.updateProjectionMatrix()
  renderer.setSize(stage.clientWidth,stage.clientHeight)
  camera.position.set(-10,18,-19).multiplyScalar(Math.max(1,1/camera.aspect))
  controls.update()
}).observe(stage)

const palette = [
 'residencial/casa_simples','residencial/casa_sobrado','residencial/casas_geminadas',
 'residencial/predio_apartamentos','residencial/predio_alto','comercial/mercado',
 'comercial/restaurante','comercial/banco','publicos/bombeiros','publicos/posto_saude',
 'vegetacao/ipe_amarelo','vegetacao/buriti','vegetacao/araucaria','ruas/praca',
 'ruas/estacionamento','ruas/asfalto_reta','ruas/asfalto_curva','ruas/asfalto_cruzamento',
 'ruas/asfalto_faixa_pedestre','terreno/grama'
]
const vehicles = ['carro','taxi','carro_eletrico','ambulancia'].map(v=>'veiculos/'+v)
const loader = new GLTFLoader(), assets = {}
async function load(id){
  const {scene:root} = await loader.loadAsync('/kit-cidade-lowpoly/models/'+id+'.glb')
  root.traverse(o=>{o.castShadow = o.receiveShadow = true})
  assets[id] = root
}
await Promise.all([...palette,...vehicles].map(load)).catch(e=>{
  hint.value = 'Falha ao carregar o bairro. Recarregue a página.'
  throw e
})
const catalog = await (await fetch('/kit-cidade-lowpoly/models/catalogo.json')).json()
let brush = 0, angle = 0
const name = i=>catalog[palette[i]].descricao.split(/:| \(/)[0]
function tool(){
  hint.value = name(brush)+' · '+angle*90+'°'
  for(const b of $('nav').children) b.setAttribute('aria-current',Number(b.value)===brush)
}
palette.forEach((id,i)=>{
  const b = document.createElement('button'), img = new Image()
  img.src = '/kit-cidade-lowpoly/previews/'+id+'.jpg'
  img.alt = ''
  b.value = i
  b.append(img,i===19?'Grama · apagar':name(i))
  b.onclick = ()=>{brush=i; angle=0; tool()}
  $('nav').append(b)
})
$('#rotate').onclick = ()=>{angle=(angle+1)%4;tool()}
tool()

const lots = [], past = []
function paint(lot,code){
  lot.clear()
  const id = palette[Math.floor(code/4)]
  if(!/^(ruas|terreno)/.test(id)) lot.add(assets['terreno/grama'].clone())
  const piece = assets[id].clone()
  piece.rotation.y = code%4*Math.PI/2
  lot.add(piece)
  lot.userData.code = code
}
for(let z=-3;z<=3;z++) for(let x=-4;x<=4;x++){
  const lot = new T.Group()
  lot.position.set(x*2,0,z*2)
  city.add(lot)
  const a = Math.abs(x), b = Math.abs(z)
  if((a===3 && b<=2)||(b===2 && a<=3)){
    // The exported corner connects -X to -Z before rotation.
    const corner = a===3 && b===2
    const turn = corner ? (x>0 ? (z>0?0:1) : (z>0?3:2)) : Number(b===2)
    paint(lot,4*(corner?16:b===2 && x===0?18:15)+turn)
  } else {
    const i = [10,0,2,11,5,3,12,6,1,13,7,9,10,8,1][(lots.length*7)%15]
    const turn = a===4 || (a===2 && b===0) ? (x>0?1:3) : (z===3 || z===-1?0:2)
    paint(lot,4*(z===0 && a<2?13:z>1?i:i===3?0:i)+turn)
    lots.push(lot)
  }
}
function edit(lot,code){
  past.push([lot,lot.userData.code])
  $('#undo').disabled = false
  paint(lot,code)
  save()
}
$('#undo').onclick = ()=>{
  paint(...past.pop())
  save()
  $('#undo').disabled = !past.length
}
const ray = new T.Raycaster()
let start
canvas.onpointerdown = e=>{start=[e.clientX,e.clientY]}
canvas.onpointerup = e=>{
  if(walking || !start || e.button || Math.hypot(start[0]-e.clientX,start[1]-e.clientY)>5) return
  const r = canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera)
  let obj = ray.intersectObject(city)[0]?.object
  if(!obj) return
  while(obj.parent!==city) obj=obj.parent
  if(!lots.includes(obj)){ hint.value='Via fixa · escolha outro lote'; return }
  edit(obj,brush*4+angle)
  tool()
}

function person(i){
  const body = new T.Group()
  function box(w,h,d,color,x,y){
    const mesh = new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}))
    mesh.position.set(x,y,0)
    mesh.castShadow = true
    body.add(mesh)
    return mesh
  }
  const skin = [0x994f33,0xefaf86,0x603825][i%3]
  box(.14,.17,.09,[0xf47739,0x149091,0xffce42][i%3],0,.255)
  box(.105,.115,.105,skin,0,.4)
  const limbs = []
  for(const side of [-1,1]){
    for(const arm of [false,true]){
      const limb = box(.044,.17,.048,arm?skin:0x283858,side*(arm?.094:.04),arm?.32:.17)
      limb.geometry.translate(0,-.085,0)
      limbs.push(limb)
    }
  }
  body.stride = t=>limbs.forEach((l,k)=>l.rotation.x=Math.sin(t)*.5*(k===0||k===3?1:-1))
  return body
}
const actors = Array.from({length:20},(_,i)=>{
  const walk = i>=8, reverse = i%2
  const obj = walk ? person(i) : assets[vehicles[Math.floor(i/2)]].clone()
  scene.add(obj)
  return {obj,walk,reverse,offset:Math.floor((walk?i-8:i)/2)/(walk?6:4)}
})
const key = 'cidade-br-v1'
const snapshot = ()=>lots.map(l=>l.userData.code.toString(36).padStart(2,'0')).join('')
let shared = location.hash.startsWith('#v1=')
function save(){
  if(shared) return
  try { localStorage.setItem(key,snapshot()) }
  catch { hint.value = 'Sem armazenamento local. Use Copiar bairro.' }
}
function restore(data){
  if(!data || data.length!==lots.length*2 || !/^[0-9a-z]+$/.test(data)) return
  const codes = data.match(/../g).map(s=>parseInt(s,36))
  if(codes.some(c=>c>=palette.length*4)) return
  lots.forEach((l,i)=>{if(l.userData.code!==codes[i]) paint(l,codes[i])})
}
if(shared) restore(location.hash.slice(4))
else {
  try { restore(localStorage.getItem(key)) } catch { hint.value='Armazenamento indisponível' }
}
$('#save').hidden = !shared
$('#save').onclick = ()=>{
  if(!confirm('Substituir o bairro salvo neste navegador?')) return
  shared = false
  save()
  history.replaceState(null,'',location.pathname)
  $('#save').hidden = true
}
$('#copy').onclick = async ()=>{
  const link = location.origin+location.pathname+'#v1='+snapshot()
  try { await navigator.clipboard.writeText(link); hint.value='Link do bairro copiado' }
  catch { prompt('Copie o link do bairro',link) }
}
window.addEventListener('hashchange',()=>location.reload())
let walking = false, paused = false, distance = 0, yaw = 0, pitch = .06, drag
const overview = new T.Vector3()
$('#walk').onclick = ()=>{
  walking = !walking
  controls.enabled = !walking
  $('#walk').textContent = walking?'Voltar ao mapa':'Passear'
  $('#pause').hidden = !walking
  if(walking){
    overview.copy(camera.position)
    hint.value = 'Arraste para olhar ao redor'
    yaw = 0
    pitch = .06
  } else {
    camera.position.copy(overview)
    controls.update()
    tool()
  }
}
$('#pause').onclick = ()=>{
  paused = !paused
  $('#pause').textContent = paused?'Continuar':'Pausar'
}
canvas.addEventListener('pointerdown',e=>{
  if(!walking) return
  canvas.setPointerCapture(e.pointerId)
  drag = [e.clientX,e.clientY,yaw,pitch]
})
canvas.addEventListener('pointermove',e=>{
  if(!walking || !drag) return
  yaw = drag[2]+(e.clientX-drag[0])*.006
  pitch = T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.006,-1.2,1.2)
})
canvas.addEventListener('lostpointercapture',()=>{drag=null})
function stroll(dt){
  if(!paused) distance += dt*.85
  const p = route(1.76,distance)
  camera.position.set(p.x,.51,p.z)
  camera.rotation.set(pitch,Math.atan2(-p.dx,-p.dz)+yaw,0,'YXZ')
}
$('#export').onclick = async ()=>{
  const button = $('#export')
  button.disabled = true
  const snapshot = city.clone()
  try {
    const {GLTFExporter} = await import('three/addons/exporters/GLTFExporter.js')
    const bytes = await new GLTFExporter().parseAsync(snapshot,{binary:true})
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}))
    a.download = 'bairro.glb'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  } catch(error){
    hint.value = 'Falha ao exportar o bairro'
    console.error(error)
  } finally { button.disabled=false }
}
let elapsed = 0, last = performance.now(), hour = 14
$('#hour').oninput = ()=>{hour=Number($('#hour').value);$('#cycle').checked=false}
renderer.setAnimationLoop(now=>{
  const dt = Math.min(.1,(now-last)/1000)
  last = now
  elapsed += dt
  if($('#cycle').checked) hour = (hour+dt*.4)%24
  $('#hour').value = Math.floor(hour)
  $('#time').value = Math.floor(hour)+'h'
  const phase = (hour-6)*Math.PI/12
  const light = Math.max(0,Math.sin(phase))
  scene.background = new T.Color(0x192343).lerp(new T.Color(0xb9dce6),light)
  sky.intensity = .62+1.2*light
  sun.position.set(14*Math.cos(phase),18*light+2,-8)
  sun.intensity = 2.1*light
  for(const {obj,walk,reverse,offset} of actors){
    obj.visible = !(walking && walk && reverse) && $(walk?'#people':'#traffic').checked
    const radius = 1+(reverse?1:-1)*(walk?.83:.32)
    const p = route(radius,elapsed*(walk?.48:1.7)*(reverse?-1:1),offset)
    obj.position.set(p.x,walk?.073:.044,p.z)
    obj.rotation.y = Math.atan2(-p.dx,-p.dz)+(reverse?Math.PI:0)
    obj.stride?.(elapsed*7+offset*13)
  }
  if(walking) stroll(dt)
  renderer.render(scene,camera)
})
