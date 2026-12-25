import {studio} from './studio.js'
import {strokeCells,index,footprint,connect,base,grass,same,serialize,parse} from './planner.js'
import {waterView} from './water.js'
import {style,asset,lighting,release} from './styles.js'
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
const water = waterView(renderer,scene,camera,sun)
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias = .008
scene.add(city,sky,sun)
let overhead=false, advanced, framed=false
function frame(){
  controls.target.set(0,0,0)
  camera.position.set(...(overhead?[0,32,.001]:[-11,20,-21])).multiplyScalar(Math.max(1,1.14/camera.aspect))
  controls.update()
}
new ResizeObserver(()=>{
  camera.aspect = stage.clientWidth/stage.clientHeight
  camera.updateProjectionMatrix()
  renderer.setSize(stage.clientWidth,stage.clientHeight)
  if(!framed||(!advanced?.active&&!walking))frame()
  framed=true
}).observe(stage)

const palette = [
 'residencial/casa_simples','residencial/casa_sobrado','residencial/casas_geminadas',
 'residencial/predio_apartamentos','residencial/predio_alto','comercial/mercado',
 'comercial/restaurante','comercial/banco','publicos/bombeiros','publicos/posto_saude',
 'vegetacao/ipe_amarelo','vegetacao/buriti','vegetacao/araucaria','ruas/praca',
 'ruas/estacionamento','ruas/asfalto_reta','ruas/asfalto_curva','ruas/asfalto_cruzamento',
 'ruas/asfalto_faixa_pedestre','terreno/grama',
 'terreno/agua','terreno/margem_reta','terreno/margem_canto','ruas/ponte','ruas/ponte_terra'
]
const vehicles = ['carro','taxi','carro_eletrico','ambulancia'].map(v=>'veiculos/'+v)
const catalog = await (await fetch('/kit-cidade-lowpoly/models/catalogo.json')).json()
palette.push(...Object.keys(catalog).filter(id=>!palette.includes(id)).sort())
const name = id=>catalog[id].descricao.split(/:| \(/)[0]
const loader = new GLTFLoader()
let currentStyle=style(), assets={}, busy=false, walking=false
const lotMixers=new Map()
async function loadSet(plan,quality,cache){
  const ids=new Set([...vehicles,grass,...plan.flatMap(lot=>lot.map(p=>p[0]))])
  await Promise.all([...ids].map(async id=>{
    if(cache[id]) return
    const {scene:root,animations}=await loader.loadAsync(asset(id,quality))
    root.animations=animations
    water.prepare(root,quality)
    root.traverse(o=>{o.castShadow=o.receiveShadow=true})
    const size=new T.Box3().setFromObject(root).getSize(new T.Vector3())
    cache[id]={root,fit:Math.min(1,2/Math.max(size.x,size.z)),light:lighting(id,root)}
  }))
}
function paint(lot,layers){
  const mixers=[]
  lotMixers.set(lot,mixers)
  lot.clear()
  if(!/^(ruas|terreno)\//.test(layers[0][0])) lot.add(assets[grass].root.clone())
  for(const [id,r,s,x,z,finish=0] of layers){
    const {root,fit}=assets[id]
    const piece=root.clone()
    piece.userData.assetId=id
    piece.userData.finish=finish
    piece.rotation.y=r*Math.PI/2
    piece.scale.setScalar(fit*s/100)
    piece.position.set(x/100,0,z/100)
    lot.add(piece)
    if(piece.animations.length){
      const mixer=new T.AnimationMixer(piece)
      const clip=piece.animations[0]
      mixer.clipAction(clip).play().time=Math.abs(lot.position.x*1.37+lot.position.z*.73+x)%clip.duration
      mixers.push(mixer)
    }
  }
}
const initial=[], free=[]
for(let z=-3;z<=3;z++) for(let x=-4;x<=4;x++){
  const lot=new T.Group()
  lot.position.set(x*2,0,z*2)
  city.add(lot)
  const a=Math.abs(x), b=Math.abs(z), corner=a===3 && b===2
  if((a===3 && b<=2)||(b===2 && a<=3)){
    const turn=corner ? (x>0 ? (z>0?0:1) : (z>0?3:2)) : Number(b===2)
    initial.push([[palette[corner?16:b===2 && x===0?18:15],turn,100,0,0]])
  }else{
    const i=[10,0,2,11,5,3,12,6,1,13,7,9,10,8,1][(free.length*7)%15]
    const turn=a===4 || (a===2 && b===0) ? (x>0?1:3) : (z===3 || z===-1?0:2)
    free.push(initial.length)
    initial.push([[palette[z===0 && a<2?13:z>1?i:i===3?0:i],turn,100,0,0]])
  }
}
const key='cidade-br-v1'
let shared=/^#v[12]=/.test(location.hash), data
try { data=shared ? location.hash.slice(location.hash.startsWith('#v1=')?4:1) : localStorage.getItem(key) } catch {}
let plan=parse(data,initial,free,palette)||initial
const snapshot=()=>serialize(plan,initial,free,palette)
await loadSet(plan,currentStyle,assets).catch(error=>{
  hint.value='Falha ao carregar o bairro. Recarregue a página.'
  throw error
})
plan.forEach((lot,i)=>paint(city.children[i],lot))
const modes=document.querySelectorAll('[data-mode]'), past=[], future=[]
let mode='single', stroke=null
let brush=palette[0], angle=0, anchor=null, coating=0
const value=id=>Number($('#'+id).value)
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const categories={agua:'Água e saneamento',beira_rio:'Beira-rio',publicos:'Públicos',vegetacao:'Vegetação',mobiliario:'Mobiliário',residuos:'Resíduos',veiculos:'Veículos'}
for(const category of [...new Set(palette.map(id=>catalog[id].categoria))].sort()){
  $('#category').add(new Option(categories[category]||category[0].toUpperCase()+category.slice(1),category))
}
function filter(){
  const q=normalize($('#search').value.trim()), category=$('#category').value
  let count=0
  for(const b of $('nav').children){
    const id=palette[b.value]
    b.hidden=!!(category && catalog[id].categoria!==category)||!normalize(name(id)+' '+id.replaceAll('_',' ')).includes(q)
    if(!b.hidden) count++
  }
  $('#total').value=count+' / '+palette.length
  $('nav').scrollTop=0
}
$('#category').onchange=$('#search').oninput=filter
function tool(){
  preview.visible=false
  const label=name(brush)+' · '+angle*90+'°'
  const step=anchor===null?'Arraste ou clique no início':'Clique no fim'
  for(const b of modes) b.setAttribute('aria-pressed',b.dataset.mode===mode)
  canvas.style.cursor=mode==='orbit'?'grab':'crosshair'
  hint.value=({
    line:label+' · '+step,area:label+' · '+step,
    road:'Rua · '+step,orbit:'Arraste para orbitar · Pinça ou roda para zoom',
    forest:'Bosque misto · '+value('density')+'% · raio de '+value('radius')+' lotes',
    add:label+' · Adicionar ao lote',pick:'Clique para copiar a camada superior',
    erase:'Remover a última camada ou limpar o lote'
  })[mode]||label+' · Arraste para pintar · Botão direito para opções'
  for(const b of $('nav').children) b.setAttribute('aria-current',palette[b.value]===brush)
}
function cancel(){endStroke();$('#block').hidden=true;anchor=null;tool()}
function choose(id,r=0,s=100,x=0,z=0,finish=0){
  coating=finish
  advanced.exitCamera()
  brush=id
  angle=r
  if(!['add','area','line'].includes(mode)) mode='single'
  for(const [key,n] of Object.entries({size:s,dx:x,dz:z})){
    $('#'+key).value=n
    $('#'+key).oninput()
  }
  cancel()
}
palette.forEach((id,i)=>{
  const b=document.createElement('button'), img=new Image()
  img.loading='lazy'
  img.src='/kit-cidade-lowpoly/previews/'+id+'.jpg'
  img.alt=''
  b.value=i
  b.title=catalog[id].descricao
  b.append(img,name(id))
  b.onclick=()=>choose(id)
  $('nav').append(b)
})
filter()
const preview=new T.Group()
scene.add(preview)
const marker=new T.Mesh(new T.PlaneGeometry(1.94,1.94),new T.MeshBasicMaterial({
  color:0x51edbd,transparent:true,opacity:.38,depthTest:false,depthWrite:false
}))
marker.rotation.x=-Math.PI/2
marker.renderOrder=10
const grid=new T.Group()
for(const lot of city.children){
  const cell=marker.clone()
  cell.position.copy(lot.position)
  preview.add(cell)
  const edge=new T.LineSegments(new T.EdgesGeometry(marker.geometry),new T.LineBasicMaterial({
    color:0xffffff,transparent:true,opacity:.65,depthTest:false,depthWrite:false
  }))
  edge.rotation.x=-Math.PI/2
  edge.position.copy(lot.position)
  grid.add(edge)
}
scene.add(grid)
grid.visible=false
$('#grid').onchange=()=>{grid.visible=$('#grid').checked}
const sliders=document.querySelectorAll('#adjust input')
for(const el of sliders){
  el.oninput=()=>{
    el.nextElementSibling.value=el.value+(['size','density'].includes(el.id)?'%':'')
    tool()
  }
  el.oninput()
}
$('#reset').onclick=()=>sliders.forEach(el=>{el.value=el.defaultValue;el.oninput()})
for(const button of modes) button.onclick=()=>{
  advanced.exitCamera()
  mode=button.dataset.mode
  if(mode==='forest'||mode==='add') $('#adjust').open=true
  cancel()
}
$('#rotate').onclick=()=>{angle=(angle+1)%4;tool()}
$('#lock').onchange=cancel
$('#top').onclick=()=>{
  advanced.exitCamera()
  overhead=!overhead
  frame()
  $('#top').textContent=overhead?'Perspectiva':'Vista superior'
  cancel()
}
function sync(){
  const intact=initial.every((lot,i)=>free.includes(i)||same(lot[0],plan[i][0].slice(0,5)))
  for(const id of ['traffic','people','walk']) $('#'+id).disabled=!intact
  $('#walk').title=intact?'':'Reponha o circuito para passear'
  $('#walk').textContent=walking?'Voltar ao mapa':intact?'Passear':'Sem circuito'
  $('#undo').disabled=!past.length||busy||walking
  $('#redo').disabled=!future.length||busy||walking
  $('#preset').disabled=busy||walking
  $('#style').disabled=$('#export').disabled=busy
}
sync()
if($('#walk').disabled) $('#lock').checked=false
async function apply(next,direction='edit'){
  if(busy||walking) return
  cancel()
  if(same(plan,next)) return
  busy=true
  sync()
  try{
    await loadSet(next,currentStyle,assets)
    if(direction==='undo') {past.pop();future.push(plan)}
    else{
      if(direction==='redo') future.pop()
      else future.length=0
      past.push(plan)
      if(past.length>100) past.shift()
    }
    next.forEach((lot,i)=>{if(!same(lot,plan[i])) paint(city.children[i],lot)})
    advanced.changed()
    plan=next
    save()
  }catch(error){
    console.error(error)
    hint.value='Falha ao carregar a peça. Tente novamente.'
  }finally{busy=false;sync()}
}
$('#undo').onclick=()=>apply(past.at(-1),'undo')
$('#redo').onclick=()=>apply(future.at(-1),'redo')
$('#preset').onchange=e=>{
  const preset=e.target.value
  e.target.value=''
  if(!preset) return
  $('#lock').checked=preset!=='empty'
  apply(initial.map((lot,i)=>preset==='original'||preset==='ring'&&!free.includes(i)?lot:base(grass)))
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') cancel()
  if(e.target.matches('input,select,textarea')||walking) return
  if(e.ctrlKey||e.metaKey){
    if(e.key.toLowerCase()==='z'||e.key.toLowerCase()==='y'){
      e.preventDefault()
      $(e.shiftKey||e.key.toLowerCase()==='y'?'#redo':'#undo').click()
    }
  }else if(e.key.toLowerCase()==='r') $('#rotate').click()
})

const ray=new T.Raycaster(), floor=new T.Plane(new T.Vector3(0,1,0),0)
function hit(e){
  const r=canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera)
  const p=ray.ray.intersectPlane(floor,new T.Vector3())
  return p?index(Math.floor((p.x+9)/2),Math.floor((p.z+7)/2)):-1
}
const locked=i=>$('#lock').checked&&!free.includes(i)
const block=$('#block'), layer=$('#layer')
const settings=()=>[brush,angle,value('size'),value('dx'),value('dz'),...(coating?[coating]:[])]
const segmented=()=>['line','area','road'].includes(mode)
function highlight(cells){
  preview.children.forEach((o,j)=>{o.visible=cells.has(j)})
  preview.visible=true
}
function reconnect(next,cells){
  connect(next,cells)
  plan.forEach((lot,j)=>{if(locked(j)) next[j]=lot})
}
function openBlock(i,x,y){
  cancel()
  if(i<0||walking||busy) return
  const lot=plan[i]
  $('#lotName').textContent='Lote '+(i+1)+' · '+lot.length+(lot.length===1?' camada':' camadas')
  layer.replaceChildren()
  lot.forEach(([id,r],k)=>layer.add(new Option((k+1)+' · '+name(id)+' · '+r*90+'°',k)))
  layer.selectedIndex=lot.length-1
  layer.onchange=()=>{$('#surface').selectedIndex=lot[layer.selectedIndex][5]||0}
  layer.onchange()
  $('#surface').disabled=locked(i)
  block.dataset.lot=i
  for(const b of block.querySelectorAll('[data-action]')) b.disabled=locked(i)&&b.dataset.action!=='copy'
  $('#protected').hidden=!locked(i)
  block.hidden=false
  block.style.left=Math.max(4,Math.min(x,innerWidth-block.offsetWidth-6))+'px'
  block.style.top=Math.max(4,Math.min(y,innerHeight-block.offsetHeight-6))+'px'
  highlight(new Set([i]))
  layer.focus({preventScroll:true})
}
$('#surface').onchange=e=>{
  const i=Number(block.dataset.lot), k=layer.selectedIndex
  if(locked(i)||!advanced.active)return
  const next=plan.slice()
  next[i]=plan[i].slice()
  next[i][k]=plan[i][k].slice(0,5)
  if(e.target.selectedIndex) next[i][k].push(e.target.selectedIndex)
  apply(next)
}
$('#dismiss').onclick=cancel
document.addEventListener('pointerdown',e=>{
  if(block.hidden||block.contains(e.target)) return
  cancel()
  if(e.target===canvas&&e.button===0) e.stopPropagation()
},true)
window.addEventListener('resize',cancel)
window.addEventListener('blur',cancel)
block.onclick=e=>{
  const action=e.target.dataset.action
  if(!action||busy||walking) return
  const i=Number(block.dataset.lot), k=layer.selectedIndex
  const next=plan.slice(), lot=plan[i].slice()
  const [id,r,s,x,z]=lot[k]
  cancel()
  if(action==='copy'){mode='single';choose(id,r,s,x,z);return}
  if(locked(i)) return
  if(action==='rotate') lot[k]=[id,(r+1)%4,s,x,z,...lot[k].slice(5)]
  if(action==='adjust') lot[k]=[id,r,...settings().slice(2,5),...lot[k].slice(5)]
  if(action==='replace') lot[k]=settings()
  if(action==='erase') lot.splice(k,1)
  next[i]=action==='clear'||!lot.length?base(grass):lot
  if((!k||action==='clear')&&['erase','clear','replace'].includes(action)) reconnect(next,[i])
  apply(next)
}
canvas.addEventListener('contextmenu',e=>{
  e.preventDefault()
  if(e.pointerType==='touch') return
  const ground=hit(e)
  // A tall roof can project over another lot in perspective.
  let obj=ray.intersectObject(city)[0]?.object
  while(obj&&obj.parent!==city) obj=obj.parent
  openBlock(obj?city.children.indexOf(obj):ground,e.clientX,e.clientY)
},true)

function targets(i,from=anchor??i){
  return footprint(mode,from,i,value('radius')).filter(j=>!locked(j)||mode==='pick')
}
function extend(i){
  if(segmented()){
    stroke.cells=new Set(targets(i,anchor??stroke.first))
  }else{
    for(const j of strokeCells(stroke.last,i)){
      for(const cell of targets(j)) stroke.cells.add(cell)
    }
  }
  stroke.last=i
  highlight(stroke.cells)
}
function endStroke(){
  if(!stroke) return
  clearTimeout(stroke.timer)
  const id=stroke.id
  stroke=null
  if(canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
}
canvas.addEventListener('pointerdown',e=>{
  if(walking) return
  if(e.button===2){e.stopImmediatePropagation();return}
  if(mode==='orbit'||e.altKey||e.button!==0) return
  // Claim the pointer before OrbitControls starts rotating the camera.
  e.stopImmediatePropagation()
  if(!e.isPrimary){cancel();return}
  if(busy) return
  const i=hit(e)
  if(i<0) return
  canvas.setPointerCapture(e.pointerId)
  stroke={id:e.pointerId,first:i,last:i,cells:new Set()}
  extend(i)
  if(e.pointerType==='touch'){
    stroke.timer=setTimeout(()=>openBlock(i,e.clientX,e.clientY),550)
    stroke.x=e.clientX
    stroke.y=e.clientY
  }
},true)
canvas.onpointerleave=()=>{if(!stroke&&block.hidden) preview.visible=false}
canvas.onpointermove=e=>{
  if(walking||busy||!block.hidden) return
  if(stroke){
    if(e.pointerId!==stroke.id) return
    const i=hit(e)
    if(i!==stroke.first||Math.hypot(e.clientX-stroke.x,e.clientY-stroke.y)>7) clearTimeout(stroke.timer)
    if(i>=0&&i!==stroke.last) extend(i)
    return
  }
  preview.visible=false
  if(e.buttons||mode==='orbit'||e.altKey) return
  const i=hit(e)
  if(i>=0) highlight(new Set(targets(i)))
}
for(const event of ['pointercancel','lostpointercapture']){
  canvas.addEventListener(event,e=>{if(stroke?.id===e.pointerId) cancel()})
}
const trees=['vegetacao/ipe_amarelo','vegetacao/buriti','vegetacao/araucaria','vegetacao/arbustos']
canvas.onpointerup=e=>{
  if(!stroke||stroke.id!==e.pointerId) return
  const i=hit(e)
  if(i<0||walking||busy){cancel();return}
  extend(i)
  const {first,cells}=stroke
  endStroke()
  preview.visible=false
  if(mode==='pick'){choose(...plan[i].at(-1));return}
  if(!cells.size){hint.value='Desmarque Proteger circuito para editar esta via';return}
  if(segmented()&&anchor===null&&first===i){anchor=i;tool();return}
  const next=plan.slice(), piece=settings()
  for(const j of cells){
    if(mode==='add'){
      if(plan[j].length>=6){hint.value='Limite de seis camadas por lote';return}
      next[j]=[...plan[j],piece]
    }else if(mode==='erase'){
      next[j]=plan[j].length>1?plan[j].slice(0,-1):base(grass)
    }else if(mode==='forest'){
      if(plan[j][0][0]!==grass||plan[j].length>1||j!==i&&Math.random()*100>=value('density')) continue
      const jitter=()=>Math.floor(Math.random()*13-6)*5
      next[j]=[[trees[Math.floor(Math.random()*trees.length)],Math.floor(Math.random()*4),
        Math.min(150,Math.max(25,value('size')+5*Math.round(jitter()/10))),jitter(),jitter()]]
    }else next[j]=mode==='road'?base('ruas/asfalto_reta'):[piece]
  }
  if(mode==='road'||mode==='erase') reconnect(next,cells)
  apply(next)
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
  const obj = walk ? person(i) : assets[vehicles[Math.floor(i/2)]].root.clone()
  scene.add(obj)
  return {obj,walk,reverse,offset:Math.floor((walk?i-8:i)/2)/(walk?6:4)}
})
function bindWheels(){
  for(const actor of actors){
    if(actor.walk) continue
    actor.wheels = actor.obj.children.filter(o=>o.name.startsWith('roda_'))
      .map(o=>({o,base:o.quaternion.clone(),radius:o.position.y}))
  }
}
bindWheels()

$('#style').onchange = async ()=>{
  busy=true
  sync()
  hint.value = 'Carregando estilo…'
  try {
    const old = assets
    const cache={}
    await loadSet(plan,style(),cache)
    advanced.reset()
    assets=cache
    plan.forEach((lot,i)=>paint(city.children[i],lot))
    actors.forEach((actor,i)=>{
      if(actor.walk) return
      scene.remove(actor.obj)
      actor.obj = assets[vehicles[Math.floor(i/2)]].root.clone()
      scene.add(actor.obj)
    })
    bindWheels()
    Object.values(old).forEach(({root})=>release(root))
    currentStyle = style()
    const url=new URL(location.href)
    url.searchParams.set('estilo',style())
    history.replaceState(null,'',url)
    tool()
  } catch(error){
    console.error(error)
    $('#style').value = currentStyle
    hint.value = 'Não foi possível trocar o estilo'
  } finally {
    busy=false
    sync()
  }
}
function save(){
  if(shared) return
  try { localStorage.setItem(key,snapshot()) }
  catch { hint.value = 'Sem armazenamento local. Use Copiar bairro.' }
}
$('#save').hidden = !shared
$('#save').onclick = ()=>{
  if(!confirm('Substituir o bairro salvo neste navegador?')) return
  shared = false
  save()
  history.replaceState(null,'',location.pathname+location.search)
  $('#save').hidden = true
}
$('#copy').onclick = async ()=>{
  const data=snapshot()
  const link=location.origin+location.pathname+location.search+'#'+(data.startsWith('v2=')?'':'v1=')+data
  try { await navigator.clipboard.writeText(link); hint.value='Link do bairro copiado' }
  catch { prompt('Copie o link do bairro',link) }
}
window.addEventListener('hashchange',()=>location.reload())
let paused = false, distance = 0, yaw = 0, pitch = .06, drag
const overview = new T.Vector3()
$('#walk').onclick = ()=>{
  advanced.exitCamera()
  walking = !walking
  cancel()
  sync()
  grid.visible=!walking && $('#grid').checked
  $('#edit').hidden=walking
  $('#top').disabled=walking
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
  busy=true
  sync()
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
  } finally { busy=false;sync() }
}
advanced=studio({scene,camera,controls,renderer,city,actors,sun,grid,preview,frame,
  orbit(){mode='orbit';cancel()},editing:{walking:()=>walking,restoreTool(){mode='single';cancel()}}})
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
  for(const {light:illuminate} of Object.values(assets)) illuminate(Math.max(0,1-light*3),elapsed)
  for(const group of lotMixers.values()) for(const mixer of group) mixer.update(dt)
  for(const {obj,walk,reverse,offset,wheels} of actors){
    if(wheels) for(const {o,base,radius} of wheels){
      o.quaternion.copy(base)
      o.rotateX(elapsed*1.7/radius)
    }
    obj.visible = !$('#walk').disabled && !(walking && walk && reverse) && $(walk?'#people':'#traffic').checked
    const radius = 1+(reverse?1:-1)*(walk?.83:.32)
    const p = route(radius,elapsed*(walk?.48:1.7)*(reverse?-1:1),offset)
    obj.position.set(p.x,walk?.073:.044,p.z)
    obj.rotation.y = Math.atan2(-p.dx,-p.dz)+(reverse?Math.PI:0)
    obj.stride?.(elapsed*7+offset*13)
  }
  if(walking) stroll(dt)
  const rain=advanced.tick(dt,elapsed,light,sky)
  if(currentStyle!=='low') water.update(city,elapsed,.15+.85*light,rain,!advanced.active||$('#reflection').value!=='0')
  advanced.captureIfRequested()
  renderer.render(scene,camera)
})
