const selector = document.querySelector('#style')
const params = new URLSearchParams(location.search)
if(['detail','pbr'].includes(params.get('estilo'))) selector.value = params.get('estilo')
export const style = ()=>selector.value
export const variants = await (await fetch('/kit-cidade-lowpoly/variants/index.json')).json()

export function asset(id,quality=style()){
  if(quality!=='low') return '/kit-cidade-lowpoly/variants/'+quality+'/'+id+'.glb'
  if(variants[id].motion) return '/kit-cidade-lowpoly/variants/motion/'+id+'.glb'
  return (variants[id].detail.motion.length?'/kit-cidade-lowpoly/animated/':'/kit-cidade-lowpoly/models/')+id+'.glb'
}

export function release(root){
  root.traverse(o=>{
    o.geometry?.dispose()
    for(const texture of [o.material?.map,o.material?.normalMap]){
      texture?.dispose()
      texture?.image?.close?.()
    }
    o.material?.dispose()
  })
}

// Only the lab changes emission. Downloaded lights retain the original palette.
export function lighting(id,root){
  const signals = id.startsWith('mobiliario/semaforo')
  const building = /^(residencial|comercial|publicos|industrial|transporte)\//.test(id)
  const lamps = id.startsWith('mobiliario/poste_')
  const materials = new Set()
  root.traverse(o=>{if(o.material) materials.add(o.material)})
  const updates = []
  for(const m of materials){
    if(building && m.name.startsWith('vidro') || lamps && m.name==='flor_amarela'){
      m.emissive.set(0xffb454)
      updates.push(night=>{m.emissiveIntensity=night*1.3})
    }
    if(signals && ['verde','vermelho','amarelo'].includes(m.name) &&
        !(id.endsWith('pedestre') && m.name==='amarelo')){
      const color = m.color.clone()
      m.emissive.copy(color)
      updates.push((night,t)=>{
        const phase = t%10
        const active = id.endsWith('pedestre') ? (phase>=6?'verde':'vermelho') :
          phase<5?'verde':phase<6?'amarelo':'vermelho'
        m.emissiveIntensity = active===m.name?1.6:0
        m.color.copy(color).multiplyScalar(active===m.name?1:.18)
      })
    }
  }
  return (night,time)=>updates.forEach(f=>f(night,time))
}
