import * as T from 'three'
import {weather} from './weather.js'
import {buildRays} from './rays.js'

const $=id=>document.getElementById(id)
const val=id=>Number($(id).value)/100
const panel=$('studioPanel'), view=$('view'), photo=$('photo')
const u=new URL(location.href)
export function studio({scene,camera,controls,renderer,city,actors,sun,grid,preview,frame,orbit,editing}){
  const fx=weather(scene,sun)
  const finishes={}
  const groups=['Vidro','Metal','Verniz','Painel solar','Fachada','Cromo']
  for(const [i,label] of groups.entries()){
    const row=document.createElement('label')
    const slider=document.createElement('input')
    Object.assign(slider,{type:'range',min:4,max:95,value:17})
    slider.oninput=()=>{finishes[i+1]=slider.value/100}
    row.append(label,slider,document.createElement('output'))
    $('finishes').append(row)
  }
  const roots=()=>[city,...actors.map(a=>a.obj)]
  const canvas=renderer.domElement
  let enabled=false,dirty=true,wet=val('humidity'),request=false,shotUrl,turn=0
  let looking=null
  const keys=new Set()
  const normalRatio=renderer.getPixelRatio()
  const resolution=()=>renderer.setPixelRatio(enabled?normalRatio*val('quality'):normalRatio)
  const fold=closed=>{
    panel.hidden=closed
    $('panelToggle').hidden=!enabled||!closed
  }
  $('fold').onclick=()=>fold(true)
  $('panelToggle').onclick=()=>fold(false)
  function clean(on){
    document.body.classList.toggle('clean',on)
    $('restoreUI').hidden=!on
    if(on){orbit();preview.visible=grid.visible=false}
    else grid.visible=$('grid').checked&&!editing.walking()
  }
  $('clean').onclick=()=>clean(true)
  $('restoreUI').onclick=()=>clean(false)
  const flying=()=>view.value==='free'||view.value==='cinema'
  function setView(name){
    if(editing.walking()){view.value='edit';$('walk').click()}
    keys.clear()
    looking=null
    view.value=name
    controls.enabled=!flying()
    controls.minDistance=name==='street'?.22:3
    $('viewTip').textContent=name==='free'?'Arraste para olhar. WASD move, Q e E mudam a altura.':'H oculta os painéis. Botão direito ajusta o acabamento.'
    if(name==='edit'){editing.restoreTool();frame();return}
    orbit()
    if(name==='air'){
      camera.position.set(0,32,.001)
      controls.target.set(0,0,0)
    }else if(name==='street'||name==='free'){
      camera.position.set(-4.7,.57,4.08)
      controls.target.set(1,.53,3.72)
      camera.lookAt(controls.target)
    }
    if(controls.enabled)controls.update()
  }
  function syncPreset(){
    const url=new URL(location.href)
    if(view.value==='street')url.searchParams.set('vista','rua')
    else url.searchParams.delete('vista')
    if($('weather').value==='rain')url.searchParams.set('clima','chuva')
    else url.searchParams.delete('clima')
    history.replaceState(null,'',url)
  }
  view.onchange=()=>{setView(view.value);fold(true);syncPreset()}
  canvas.addEventListener('pointerdown',e=>{
    if(!enabled||view.value!=='free'||e.button)return
    canvas.setPointerCapture(e.pointerId)
    looking={x:e.clientX,y:e.clientY}
  })
  canvas.addEventListener('pointermove',e=>{
    if(!looking||view.value!=='free')return
    const rot=new T.Euler().setFromQuaternion(camera.quaternion,'YXZ')
    rot.y-=(e.clientX-looking.x)*.004
    rot.x=T.MathUtils.clamp(rot.x-(e.clientY-looking.y)*.004,-1.5,1.5)
    camera.quaternion.setFromEuler(rot)
    looking={x:e.clientX,y:e.clientY}
  })
  canvas.addEventListener('lostpointercapture',()=>{looking=null})
  window.addEventListener('blur',()=>{keys.clear();looking=null})
  document.addEventListener('keydown',e=>{
    if(!enabled||photo.open||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,textarea'))return
    if(e.code==='KeyH'&&!e.repeat)clean(!document.body.classList.contains('clean'))
    if(e.code==='Escape'&&document.body.classList.contains('clean'))clean(false)
    if(view.value==='free')keys.add(e.code)
  })
  document.addEventListener('keyup',e=>keys.delete(e.code))
  function cameraTick(dt){
    if(view.value==='cinema'){
      turn+=dt*.093
      camera.position.set(14*Math.sin(turn),6+2*Math.cos(turn*.72),14*Math.cos(turn))
      camera.lookAt(0,.65,0)
    }else if(view.value==='free'){
      const axis=(a,b)=>Number(keys.has('Key'+a))-Number(keys.has('Key'+b))
      camera.translateX(dt*3*axis('D','A'))
      camera.translateZ(dt*3*axis('S','W'))
      camera.position.y=Math.max(.13,camera.position.y+dt*3*axis('E','Q'))
    }
  }
  function sliders(){
    for(const el of panel.querySelectorAll('input[type=range]'))el.nextElementSibling.value=el.value+'%'
  }
  panel.oninput=e=>{
    if(e.target.id==='humidity'){wet=val('humidity');$('weather').value='manual'}
    if(e.target.id==='intensity')$('weather').value='rain'
    if(e.target.id==='rough'){
      for(const el of $('finishes').querySelectorAll('input')){
        el.value=e.target.value
        el.oninput()
      }
    }
    if(e.target.id==='quality')resolution()
    sliders()
  }
  $('weather').onchange=()=>{
    syncPreset()
    if($('weather').value==='after')wet=1
    if($('weather').value==='sun')wet=0
  }
  function reset(){
    fx.reset(roots())
    dirty=true
  }
  function toggle(on){
    enabled=on
    $('studio').setAttribute('aria-pressed',on)
    $('surfaceLabel').hidden=!on
    fold(!on)
    resolution()
    const url=new URL(location.href)
    if(on)url.searchParams.set('rt','1')
    else{
      for(const k of ['rt','vista','clima'])url.searchParams.delete(k)
      clean(false)
      if(view.value!=='edit')setView('edit')
      reset()
      fx.rain.visible=false
    }
    history.replaceState(null,'',url)
  }
  $('disableStudio').onclick=()=>toggle(false)
  $('studio').onclick=()=>toggle(!enabled)
  $('back').onclick=()=>photo.close()
  photo.onclose=()=>{
    URL.revokeObjectURL(shotUrl)
    shotUrl=null
    $('result').removeAttribute('src')
  }
  $('shoot').onclick=()=>{
    $('report').value='Preparando foto…'
    $('shoot').disabled=true
    request=true
  }
  function capture(){
    request=false
    const helpers=[grid.visible,preview.visible]
    grid.visible=preview.visible=false
    let rays
    try{
      if($('reflection').value==='2'){
        rays=buildRays(roots(),renderer.capabilities.maxTextureSize)
        fx.uniforms.rtNodes.value=rays.tree
        fx.uniforms.rtFaces.value=rays.faces
        fx.uniforms.rtCapture.value=true
      }
      renderer.render(scene,camera)
      const info=canvas.width+' × '+canvas.height+(rays?' · '+rays.count.toLocaleString('pt-BR')+' triângulos · 1 reflexão':'')
      canvas.toBlob(blob=>{
        $('shoot').disabled=false
        if(!blob){$('report').value='Falha ao gerar PNG';return}
        $('report').value=''
        $('stats').value=info
        shotUrl=URL.createObjectURL(blob)
        $('result').src=$('png').href=shotUrl
        photo.showModal()
      },'image/png')
    }catch(error){
      $('report').value=error.message
      $('shoot').disabled=false
    }finally{
      fx.uniforms.rtCapture.value=false
      fx.uniforms.rtNodes.value=fx.uniforms.rtFaces.value=null
      rays?.tree.dispose()
      rays?.faces.dispose()
      ;[grid.visible,preview.visible]=helpers
    }
  }
  function tick(dt,time,day,sky){
    if(!enabled)return 0
    if(dirty){
      for(const lot of city.children)for(const piece of lot.children){
        fx.finish(piece,piece.userData.assetId||'',piece.userData.finish)
      }
      for(const actor of actors)if(!actor.walk)fx.finish(actor.obj,'veiculos/')
      dirty=false
    }
    if(!editing.walking())cameraTick(dt)
    const w=$('weather').value, rain=w==='rain'?val('intensity'):0
    if(w!=='manual')wet=T.MathUtils.clamp(wet+dt*(rain?rain/10:-1/16),0,1)
    $('humidity').value=Math.round(wet*100)
    $('humidity').nextElementSibling.value=$('humidity').value+'%'
    const cloud=w==='cloud'?.5:rain*.78
    sun.intensity*=1-cloud
    sky.intensity*=1-cloud*.36
    scene.background.lerp(new T.Color(0x76869c),cloud*day)
    fx.tick(dt,{Wet:wet,Day:day*(1-.6*cloud),Time:time,Pools:val('pools'),Frequency:val('frequency'),Rain:rain,
      Oil:$('oil').checked,Rough:val('rough'),Strength:[0,.68,1][+$('reflection').value],Sky:scene.background},finishes)
    return rain
  }
  sliders()
  if(u.searchParams.get('rt')==='1'){
    toggle(true)
    if(u.searchParams.get('clima')==='chuva')$('weather').value='rain'
    if(u.searchParams.get('vista')==='rua')setView('street')
  }
  return {tick,reset,changed(){dirty=true},captureIfRequested(){if(enabled&&request)capture()},
    get active(){return enabled},exitCamera(){if(flying()||view.value==='street'||view.value==='air'){setView('edit');syncPreset()}}}
}
