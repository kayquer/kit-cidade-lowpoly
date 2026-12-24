import {waterView} from './water.js'
import {style,variants,asset,lighting,release} from './styles.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const $ = selector => document.querySelector(selector)
const stage = $('#stage'), status = $('[role=status]')
const renderer = new T.WebGLRenderer({antialias:true,alpha:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
renderer.shadowMap.enabled = true
stage.append(renderer.domElement)
const scene = new T.Scene(), camera = new T.PerspectiveCamera(34,1,.01,200)
const controls = new OrbitControls(camera,renderer.domElement)
controls.enablePan = false
controls.maxPolarAngle = Math.PI*.49
const sky = new T.HemisphereLight(0xffffff,0xffedd4,1.8)
const sun = new T.DirectionalLight(0xfff5df,2)
sun.castShadow = true
const water = waterView(renderer,scene,camera,sun)
sun.shadow.mapSize.set(1024,1024)
sun.shadow.normalBias = .008
const floor = new T.Mesh(new T.CylinderGeometry(2.25,2.18,.14,64),new T.MeshStandardMaterial({color:0xb7ce9a}))
floor.receiveShadow = true
const vertices = new Float32Array(420*6)
for(let i=0;i<vertices.length;i+=6){
  const x = Math.random()*6-3, y = Math.random()*5-2, z = Math.random()*6-3
  vertices.set([x,y,z,x,y+.11,z],i)
}
const geometry = new T.BufferGeometry()
geometry.setAttribute('position',new T.BufferAttribute(vertices,3))
const drops = new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xd9f2ff}))
scene.add(sky,sun,floor,drops)
function reset(){
  controls.target.set(0,0,0)
  const distance = 5.4/Math.min(1,camera.aspect)
  camera.position.set(-.55,.55,-.82).normalize().multiplyScalar(distance)
  controls.minDistance = 1
  controls.maxDistance = distance*2
  controls.update()
}
new ResizeObserver(()=>{
  camera.aspect = stage.clientWidth/stage.clientHeight
  camera.updateProjectionMatrix()
  renderer.setSize(stage.clientWidth,stage.clientHeight)
  reset()
}).observe(stage)

const json = async path => (await fetch(path)).json()
const catalog = await json('/kit-cidade-lowpoly/models/catalogo.json')
const animated = new Set(Object.keys(variants).filter(k=>variants[k].detail.motion.length))
const movement = {
  agua:'Água em movimento',bandeira:'Bandeiras',esteira:'Esteiras',folhagem:'Plantas e arbustos',
  balanco:'Balanços',barco:'Embarcações e boia',boia:'Boias de piscina',
  cancela:'Cancelas',gira:'Giro vertical',pas:'Rotores',
  persiana:'Persianas',porta:'Portas automáticas',roda:'Rodas',vento:'Árvores ao vento'
}
for(const [kind,label] of Object.entries(movement)) $('#kind').add(new Option(label,kind))
const keys = Object.keys(catalog)
const params = new URLSearchParams(location.search)
let focus = params.get('foco')
let lineIndex = Math.max(0,parseInt(params.get('linha'),10)||0)
let current = keys.includes(params.get('id')) ? params.get('id') : 'energia/parque_eolico'
const compare = $('#compare'), split = $('#split')
compare.checked = params.has('comparar') && style()!=='low'
split.value = params.get('comparar') ?? 50
$('#hour').value = params.get('hora') || 14
$('#rain').checked = params.has('chuva')
$('#play').checked = !params.has('pausa') && !matchMedia('(prefers-reduced-motion: reduce)').matches
function environment(){
  const hour = Number($('#hour').value)
  $('#time').value = hour+'h'
  drops.visible = $('#rain').checked
  const angle = (hour-6)*Math.PI/14
  const daylight = Math.sin(angle)*(drops.visible ? .55 : 1)
  sky.intensity = .66+daylight*1.25
  sun.position.set(-6*Math.cos(angle),6*Math.sin(angle)+1,-3)
  sun.intensity = .4+daylight*2
  sun.color.set(daylight<.45 ? 0xffab67 : 0xfff5df)
  stage.style.background = drops.visible ? 'linear-gradient(#638195,#becbd2)' :
    daylight<.45 ? 'linear-gradient(#635d89,#ffc792)' : ''
  const url = new URLSearchParams({id:current,hora:hour})
  if(style()!=='low') url.set('estilo',style())
  if(focus) url.set('foco',focus)
  if(focus==='esteira' && lineIndex) url.set('linha',lineIndex)
  if(compare.checked) url.set('comparar',split.value)
  $('#comparison').style.setProperty('--split',split.value+'%')
  if(drops.visible) url.set('chuva',1)
  if(!$('#play').checked) url.set('pausa',1)
  history.replaceState(null,'','?'+url)
}
for(const input of document.querySelectorAll('section input')) input.oninput = environment
$('#reset').onclick = ()=>{focus=null;reset();environment()}
$('#share').onclick = async ()=>{
  try {
    await navigator.clipboard.writeText(location.href)
    $('#share').textContent = 'Copiado!'
    setTimeout(()=>$('#share').textContent='Copiar link',1600)
  } catch { prompt('Copie o link',location.href) }
}

const loader = new GLTFLoader()
let layers = [], elapsed = 0, request = 0
$('#style').onchange = ()=>{
  if(style()==='low') compare.checked = false
  select(current,true)
}
compare.onchange = ()=>{
  if(compare.checked && style()==='low') $('#style').value = 'pbr'
  select(current,true)
}
function dispose(root){
  scene.remove(root)
  release(root)
}
function inspect(kind){
  if(!layers.length) return
  layers[0].root.updateMatrixWorld(true)
  const objects = layers[0].root.children.filter(o=>o.name.startsWith(kind+'_'))
  if(!objects.length) return
  focus = kind
  const box = new T.Box3()
  if(kind==='agua'){
    const target = objects.find(o=>o.name.startsWith('agua_queda')) || objects[0]
    box.setFromObject(target,true)
  } else if(kind==='esteira'){
    // All loads move during playback. Frame the full transport line.
    const lines = [...new Set(objects.map(o=>o.name.split('_').slice(0,4).join('_')+'_'))]
    const line = lines[lineIndex%lines.length]
    for(const o of objects) if(o.name.startsWith(line)) box.expandByObject(o,true)
  } else box.setFromObject(objects[0],true)
  box.getCenter(controls.target)
  const pool = kind==='agua' && current.startsWith('anexos/piscina')
  const framing = kind!=='agua' ? 1.94 : current==='energia/hidreletrica' ? 2.08 : 1.34
  const distance = Math.max(.13,box.getSize(new T.Vector3()).length()*framing)/Math.min(1,camera.aspect)
  controls.minDistance = .03
  const dir = pool ? [.23,1.35,1] : kind==='agua' ? [-.36,.8,-1] : kind==='bandeira' ? [-1,.1,-.23] : kind==='esteira' ?
    (current==='residuos/cooperativa_reciclagem' ? [0,.17,-1] : [-.7,1,-.45]) : [-.48,.38,-1]
  camera.position.set(...dir).normalize().multiplyScalar(distance).add(controls.target)
  controls.update()
  environment()
}

const title = id => catalog[id].descricao.split(/:| \(/)[0]
const categoryName = id => id.replaceAll('_',' ')
async function select(id,keepCamera=false){
  if(id!==current) lineIndex = 0
  if(id!==current || !variants[id].detail.motion.includes(focus)) focus = null
  current = id
  const version = ++request
  const item = catalog[id]
  const moving = animated.has(id)
  const signal = id.startsWith('mobiliario/semaforo')
  const variant = variants[id][style()] ?? variants[id].motion ?? item
  const effects = $('#effects')
  effects.replaceChildren(signal ? 'Ciclo de luzes no navegador' : moving ? 'Ver de perto ' : '')
  for(const kind of variants[id].detail.motion){
    const button = document.createElement('button')
    button.textContent = movement[kind]
    button.dataset.kind = kind
    button.onclick = ()=>{
      lineIndex = kind==='esteira' && focus===kind ? lineIndex+1 : 0
      inspect(kind)
    }
    effects.append(button)
  }
  for(const button of document.querySelectorAll('nav button'))
    button.setAttribute('aria-current',button.value===id)
  $('small').textContent = categoryName(item.categoria)+' · CC0'
  $('h1').textContent = title(id)
  $('#facts').textContent = [variant.tris+' triângulos',variant.kb+' KB',item.cnae && 'CNAE '+item.cnae,item.setor,item.padrao,item.conservacao].filter(Boolean).join(' · ')
  $('#description').textContent = item.descricao
  $('#original').href = '/kit-cidade-lowpoly/models/'+id+'.glb'
  $('#original').textContent = style()==='low'?'Baixar GLB':'Original low poly'
  $('#animated').href = asset(id)
  $('#animated').textContent = style()==='low'?'GLB animado':'Baixar '+$('#style').selectedOptions[0].text
  $('#animated').download = item.id+'-'+(style()==='low'?'animado':style())+'.glb'
  $('#animated').hidden = !moving && style()==='low'
  $('#play').disabled = !moving && !signal
  environment()
  status.textContent = 'Carregando…'
  $('#comparison').hidden = true
  for(const layer of layers) dispose(layer.root)
  layers = []
  const paths = compare.checked ? [asset(id,'low'),asset(id)] : [asset(id)]
  const results = await Promise.allSettled(paths.map(path=>loader.loadAsync(path)))
  if(version!==request || results.some(r=>r.status==='rejected')){
    for(const r of results) if(r.status==='fulfilled') release(r.value.scene)
    if(version===request) status.textContent = 'Falha ao abrir o modelo.'
    return
  }
  // Use one transform for both layers so edges align throughout the orbit.
  const bounds = new T.Box3().setFromObject(results[0].value.scene)
  const scale = 3/bounds.getSize(new T.Vector3()).length()
  const center = bounds.getCenter(new T.Vector3()).multiplyScalar(scale)
  floor.position.y = bounds.min.y*scale-center.y-.075
  layers = results.map(({value:{scene:root,animations}},index)=>{
    water.prepare(root, index===paths.length-1?style():'low')
    root.scale.multiplyScalar(scale)
    root.position.sub(center)
    root.traverse(o=>{o.castShadow = o.receiveShadow = true})
    scene.add(root)
    const mixer = new T.AnimationMixer(root)
    if(animations.length) mixer.clipAction(animations[0]).play()
    return {root,mixer,lights:lighting(id,root)}
  })
  $('#right').textContent = $('#style').selectedOptions[0].text
  $('#comparison').hidden = layers.length!==2
  if(!keepCamera) reset()
  if(focus) inspect(focus)
  status.textContent = ''
}
const normalize = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
for(const category of new Set(keys.map(id=>catalog[id].categoria)))
  $('#category').add(new Option(categoryName(category),category))
function filter(){
  const nav = $('nav')
  nav.replaceChildren()
  const query = normalize($('#q').value.trim())
  for(const id of keys){
    const item = catalog[id]
    if($('#category').value && item.categoria!==$('#category').value) continue
    if($('#kind').value && !variants[id].detail.motion.includes($('#kind').value)) continue
    if($('#moving').checked && !animated.has(id)) continue
    if(!normalize([id,title(id),item.cnae].join(' ')).includes(query)) continue
    const button = document.createElement('button')
    button.value = id
    button.setAttribute('aria-current',id===current)
    const img = new Image()
    img.loading = 'lazy'
    img.alt = ''
    img.src = '/kit-cidade-lowpoly/previews/'+id+'.jpg'
    button.append(img,title(id))
    button.onclick = ()=>{select(id); stage.scrollIntoView({block:'nearest'})}
    nav.append(button)
  }
  $('#count').value = nav.childElementCount+(nav.childElementCount===1?' modelo':' modelos')
  if(!nav.childElementCount) nav.textContent = 'Nenhum resultado. Revise os filtros.'
}
$('aside').oninput = filter
filter()
select(current)
let last = performance.now()
renderer.setAnimationLoop(now=>{
  const dt = Math.min(.1,(now-last)/1000)
  last = now
  if($('#play').checked){
    elapsed += dt
    for(const layer of layers) layer.mixer.update(dt)
  }
  const night = Math.max(0,(Math.abs(Number($('#hour').value)-13)-4)/3)
  for(const layer of layers) layer.lights(night,elapsed)
  if(drops.visible){
    for(let i=1;i<vertices.length;i+=6){
      vertices[i] -= dt*4
      if(vertices[i] < -2) vertices[i] += 5
      vertices[i+3] = vertices[i]+.11
    }
    geometry.attributes.position.needsUpdate = true
  }
  if(layers.length && variants[current].detail.motion.includes('agua')){
    if(layers.length===2) layers[0].root.visible = false
    const root = layers.at(-1).root
    root.visible = true
    water.update(root,elapsed,Math.min(1,sky.intensity/1.8),drops.visible)
  }
  if(layers.length!==2) return renderer.render(scene,camera)
  const w = stage.clientWidth, h = stage.clientHeight
  const cut = Math.round(w*Number(split.value)/100)
  renderer.setScissorTest(true)
  for(let i=0;i<2;i++){
    layers[0].root.visible = i===0
    layers[1].root.visible = i===1
    renderer.setScissor(i?cut:0,0,i?w-cut:cut,h)
    renderer.render(scene,camera)
  }
  renderer.setScissorTest(false)
})
