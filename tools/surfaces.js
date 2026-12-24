import {crc32, deflateSync} from 'node:zlib'

// Seamless, grayscale base-color maps. The palette supplies the tint.
const cache = new Map()
function chunk(type, data){
  const b = Buffer.alloc(data.length+12)
  b.writeUInt32BE(data.length)
  b.write(type,4)
  data.copy(b,8)
  b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4)
  return b
}
// Compute tangent-space normals from periodic height fields. The Y axis
// of the PNG runs down, opposite to the V axis of the surface in Blender.
function normalMap(kind){
  const key = kind+'-normal'
  if(cache.has(key)) return cache.get(key)
  const n = 128
  const header = Buffer.alloc(13)
  header.writeUInt32BE(n,0)
  header.writeUInt32BE(n,4)
  header[8] = 8
  header[9] = 2
  const pixels = Buffer.alloc((3*n+1)*n)
  const h = new Float32Array(n*n)
  const wave = x=>Math.sin(x*Math.PI*2)
  let seed = 417
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const u=x/n, v=y/n
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    const noise = seed/4294967296-.5
    const height = {
      tecido:.27*wave(16*u)*Math.cos(Math.PI*16*v)+.24*wave(12*v)*Math.cos(Math.PI*16*u),
      telhado:.65*wave(u*12) - (y%16<2?.45:0),
      tijolo:(y%16<2 || (x+16*Math.floor(y/16))%32<2)?-.5:0,
      piso:(x%32===0 || y%32===0)?-.35:0,
      madeira:.11*wave(24*u+.5*wave(v)+.16*wave(4*v)),
      agua:.135*wave(7*v+1.8*wave(u*2-v))+.063*wave(11*u+4*v+wave(3*v))+.027*wave(23*v-6*u),
      asfalto:Math.round(noise*7)*.055,
      reboco:Math.round(noise*5)*.025,
      folha:Math.round(noise*7)*.07
    }
    h[y*n+x] = height[kind]
  }
  const sample = (x,y)=>h[((y+n)%n)*n+(x+n)%n]
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const dx = (sample(x-1,y)-sample(x+1,y))/2
    const dy = (sample(x,y+1)-sample(x,y-1))/2
    const scale = 127.5/Math.hypot(dx,dy,1)
    const pos = y*(3*n+1)+1+3*x
    pixels[pos] = Math.round(127.5+dx*scale)
    pixels[pos+1] = Math.round(127.5+dy*scale)
    pixels[pos+2] = Math.round(127.5+scale)
  }
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
  cache.set(key,png)
  return png
}

export function addNormals(doc,append){
  const indices = new Map()
  for(const material of doc.materials){
    const map = material.pbrMetallicRoughness.baseColorTexture
    if(!map || material.normalTexture) continue
    const kind = doc.images[doc.textures[map.index].source].name
    if(kind==='pintura') continue
    if(!indices.has(kind)){
      const bufferView = append(normalMap(kind))
      const source = doc.images.push({bufferView,mimeType:'image/png',name:kind+'-normal'})-1
      indices.set(kind,doc.textures.push({source})-1)
    }
    material.normalTexture = {index:indices.get(kind)}
  }
}

function texture(kind,print){
  const key = print || kind
  if(cache.has(key)) return cache.get(key)
  const n = 128
  const header = Buffer.alloc(13)
  header.writeUInt32BE(n,0)
  header.writeUInt32BE(n,4)
  header[8] = 8
  if(print) header[9] = 2
  const pixels = Buffer.alloc(((print?3:1)*n+1)*n)
  let seed = 723
  const wave = x=>Math.sin(x*2*Math.PI)
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    const noise = seed/4294967296-.5
    const u=x/n, v=y/n
    const grain = wave(3*u+wave(2*v)) + wave(7*v+2*u)
    let value = 238+noise*21+grain*4
    if(kind==='tecido'){
      const over = (Math.floor(x/8)+Math.floor(y/8))%2
      value = 216+noise*12+23*(over?wave(16*u):wave(16*v))+6*wave(32*(u+v))
      if(x<3 || x>124 || y<3 || y>124) value -= 27
    }
    if(kind==='pintura') value=251+noise*6+grain
    if(kind==='madeira') value=211+28*wave(24*u+.5*wave(v)+.16*wave(4*v))+noise*18
    if(kind==='telhado') value=217+24*wave(u*12)+noise*10-(y%16<2?42:0)
    if(kind==='tijolo') value=(y%16<2||(x+16*Math.floor(y/16))%32<2)?146:228+noise*28
    if(kind==='piso') value=(x%32<1||y%32<1)?166:234+noise*25
    if(kind==='asfalto') value=208+noise*87
    if(kind==='folha') value=200+grain*14+noise*60
    if(kind==='agua'){
      const a = wave(4*u+v+.35*wave(3*v)) + wave(5*v-2*u+.24*wave(2*u))
      const b = wave(3*v+u+.3*wave(4*u)) - wave(4*u-v+.2*wave(4*v))
      value = 215+8*grain+30*Math.exp(-8*Math.abs(a*b))
    }
    if(print){
      const x0 = Math.abs((x+.5)/n-.5), y0 = Math.abs((y+.5)/n-.5)
      const city = print==='publicos/prefeitura'
      const distance = city ? x0+y0-.33 : Math.hypot(x0,y0*.65)-.125
      const coverage = Math.max(0,Math.min(1,.5-distance*n))
      const base = city ? [66,158,56] : [63,120,191]
      const ink = city ? [255,199,44] : [244,241,234]
      for(let c=0;c<3;c++){
        pixels[y*(3*n+1)+1+x*3+c] = Math.round((base[c]*(1-coverage)+ink[c]*coverage)*value/255)
      }
    } else pixels[y*(n+1)+1+x] = Math.max(0,Math.min(255,value))
  }
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
  cache.set(key,png)
  return png
}

export function surfaces(doc, append, id){
  const indices = new Map()
  doc.images = []
  doc.textures = []
  for(const material of doc.materials){
    const m = material.pbrMetallicRoughness, name = material.name
    const glass = /^(vidro|painel_solar)/.test(name)
    const metal = name.startsWith('metal')
    const water = name.startsWith('liquido_')
    const paint = id.startsWith('veiculos/') && !glass && !metal && name!=='escuro'
    m.metallicFactor = metal ? .78 : paint ? .24 : 0
    m.roughnessFactor = glass ? .16 : metal ? .33 : water ? .21 : paint ? .27 : .82
    if(water) m.roughnessFactor = name==='liquido_turva' ? .31 : name==='liquido_piscina' ? .105 : .17
    if(glass || metal) continue
    let kind = 'reboco'
    if(name.startsWith('tecido_')){
      kind = 'tecido'
      m.roughnessFactor = .94
    } else if(paint) kind = 'pintura'
    else if(water) kind = 'agua'
    else if(/^(madeira|telhado|tijolo|piso|asfalto)/.test(name)) kind = name.split('_')[0]
    else if(/^(grama|verde|folha|flor)/.test(name)) kind = 'folha'
    if(!indices.has(kind)){
      const print = kind==='tecido' && id.startsWith('publicos/') ? id : null
      if(print) m.baseColorFactor = [1,1,1,1]
      const png = texture(kind,print)
      const bufferView = append(png)
      const source = doc.images.push({bufferView,mimeType:'image/png',name:kind})-1
      indices.set(kind,doc.textures.push({source})-1)
    }
    m.baseColorTexture = {index:indices.get(kind)}
  }
}
