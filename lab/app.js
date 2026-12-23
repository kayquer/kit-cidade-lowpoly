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
const animated = new Set(await json('/kit-cidade-lowpoly/animated/index.json'))
const keys = Object.keys(catalog)
const params = new URLSearchParams(location.search)
let current = keys.includes(params.get('id')) ? params.get('id') : 'energia/parque_eolico'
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
  if(drops.visible) url.set('chuva',1)
  if(!$('#play').checked) url.set('pausa',1)
  history.replaceState(null,'','?'+url)
}
for(const input of document.querySelectorAll('section input')) input.oninput = environment
$('#reset').onclick = reset
$('#share').onclick = async ()=>{
  try {
    await navigator.clipboard.writeText(location.href)
    $('#share').textContent = 'Copiado!'
    setTimeout(()=>$('#share').textContent='Copiar link',1600)
  } catch { prompt('Copie o link',location.href) }
}

const loader = new GLTFLoader()
let model, mixer, request = 0
function dispose(root){
  scene.remove(root)
  root.traverse(o=>{
    o.geometry?.dispose()
    o.material?.dispose()
  })
}
const title = id => catalog[id].descricao.split(/:| \(/)[0]
const categoryName = id => id.replaceAll('_',' ')
async function select(id){
  current = id
  const version = ++request
  const item = catalog[id]
  const moving = animated.has(id)
  for(const button of document.querySelectorAll('nav button'))
    button.setAttribute('aria-current',button.value===id)
  $('small').textContent = categoryName(item.categoria)+' · CC0'
  $('h1').textContent = title(id)
  $('#facts').textContent = [item.tris+' triângulos',item.kb+' KB',item.cnae && 'CNAE '+item.cnae,item.setor,item.padrao,item.conservacao].filter(Boolean).join(' · ')
  $('#description').textContent = item.descricao
  $('#original').href = '/kit-cidade-lowpoly/models/'+id+'.glb'
  $('#animated').href = '/kit-cidade-lowpoly/animated/'+id+'.glb'
  $('#animated').hidden = !moving
  $('#play').disabled = !moving
  environment()
  status.textContent = 'Carregando…'
  if(model) dispose(model)
  model = mixer = null
  try {
    const gltf = await loader.loadAsync($(moving?'#animated':'#original').href)
    if(version!==request) return dispose(gltf.scene)
    model = gltf.scene
    const bounds = new T.Box3().setFromObject(model)
    const scale = 3/bounds.getSize(new T.Vector3()).length()
    model.scale.multiplyScalar(scale)
    model.position.sub(bounds.getCenter(new T.Vector3()).multiplyScalar(scale))
    floor.position.y = bounds.min.y*scale+model.position.y-.075
    model.traverse(o=>{o.castShadow = o.receiveShadow = true})
    scene.add(model)
    if(moving){
      mixer = new T.AnimationMixer(model)
      mixer.clipAction(gltf.animations[0]).play()
    }
    reset()
    status.textContent = ''
  } catch(error){
    if(version===request) status.textContent = 'Falha ao abrir o modelo.'
    console.error(error)
  }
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
  $('#count').value = nav.childElementCount+' modelos'
  if(!nav.childElementCount) nav.textContent = 'Nenhum resultado. Revise os filtros.'
}
$('aside').oninput = filter
filter()
select(current)
let last = performance.now()
renderer.setAnimationLoop(now=>{
  const dt = Math.min(.1,(now-last)/1000)
  last = now
  if($('#play').checked) mixer?.update(dt)
  if(drops.visible){
    for(let i=1;i<vertices.length;i+=6){
      vertices[i] -= dt*4
      if(vertices[i] < -2) vertices[i] += 5
      vertices[i+3] = vertices[i]+.11
    }
    geometry.attributes.position.needsUpdate = true
  }
  renderer.render(scene,camera)
})
