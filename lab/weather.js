import * as T from 'three'
import {traceShader} from './rays.js'

// Adapted from Cidade BR · Depois da chuva (CC0). Positions are in world
// space so wet patches remain continuous across rotated and neighboring tiles.
const head=`
uniform float rtDay,rtWet,rtPools,rtFrequency,rtRain,rtTime,rtRough,rtKind,rtStrength;
uniform bool rtOil;
uniform vec3 rtSun,rtSky;
float rtHash(vec2 p){return fract(sin(dot(p,vec2(41.3,77.9)))*3571.29);}
float rtNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(rtHash(i),rtHash(i+vec2(1,0)),f.x),mix(rtHash(i+vec2(0,1)),rtHash(i+1.),f.x),f.y);
}
`+traceShader

const shade=`
{
  vec3 P=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
  vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
  vec3 D=normalize(P-cameraPosition);
  float f=pow(1.-clamp(dot(-D,N),0.,1.),5.);
  float wet=rtWet*max(N.y,0.);
  float shine=.06*wet;
  float blur=rtRough;
  int kind=int(rtKind);
  if(kind==0) outgoingLight*=1.-.22*wet;
  if(kind==1){shine=.28+.52*f;outgoingLight*=vec3(.68,.8,.95);}
  if(kind==2)shine=.48+.34*f;
  if(kind==3)shine=.095+.7*f;
  if(kind==4){shine=.24+.55*f;outgoingLight*=vec3(.5,.7,1.);}
  if(kind==5)shine=.74+.21*f;
  if(kind==6)shine=.91;
  if(kind==7&&wet>.001){
    vec2 uv=P.xz*vec2(1.23,1.82)*(.45+1.45*rtFrequency);
    float patchValue=rtNoise(uv)+.17*rtNoise(uv*4.)+.06*rtNoise(uv*17.);
    float pool=step(.001,rtPools)*step(.001,rtFrequency)*smoothstep(1.12,1.21,patchValue+rtPools*wet*.84)*wet;
    outgoingLight*=1.-.36*wet-.42*pool;
    // A warm halo along the sidewalk after sunset.
    vec2 lamp=mod(P.xz+vec2(1.,.72),2.)-1.;
    float amber=exp(-dot(lamp,lamp)*4.)*pow(1.-rtDay,3.);
    outgoingLight+=vec3(.23,.115,.035)*amber*(.45+wet);
    shine=wet*(.08+.51*f)+pool*(.5+.29*f);
    blur=mix(.54,.065,pool);
    vec2 cell=P.xz*3.;
    vec2 d=fract(cell)-.5;
    float age=fract(rtTime*1.65+rtHash(floor(cell)));
    float r=length(d)-age*.44;
    N.xz+=pool*rtRain*d/max(.001,length(d))*.082*sin(r*110.)*exp(-420.*r*r)*(1.-age);
    N=normalize(N);
    if(rtOil){
      float film=smoothstep(.72,.88,rtNoise(P.xz*2.+rtNoise(uv*6.)*.27))*wet;
      float thickness=350.+170.*sin(uv.x*3.+sin(uv.y*5.))+50.*patchValue;
      vec3 tint=.5+.5*cos(12.566*thickness*sqrt(1.46*1.46-1.+D.y*D.y)/vec3(650.,530.,460.));
      outgoingLight=mix(outgoingLight,tint*(.06+.18*rtDay),film*.8);
    }
  }
  if(kind==8)shine=.31+.53*f;
  if(kind==9)shine=0.;
  if(shine>.008&&rtStrength>0.){
    vec3 R=reflect(D,N);
    vec3 env=rtSky*(.37+.63*smoothstep(-.36,.5,R.y));
    if(rtCapture)env=traceCity(P+N*.002,R,env);
    float sunSpec=pow(max(0.,dot(R,normalize(rtSun))),mix(190.,14.,blur));
    env+=vec3(1.,.87,.64)*sunSpec*rtDay*(2.-blur);
    outgoingLight=mix(outgoingLight,env,clamp(shine*rtStrength*(1.-blur*.72),0.,.96));
  }
}
`

function classify(name,id,finish){
  if(finish) return [0,9,5,6,3][finish]
  if(/^vidro/.test(name))return id==='comercial/escritorio'?5:1
  if(/^painel_solar/.test(name))return 4
  if(/^asfalto/.test(name))return 7
  if(/^liquido/.test(name))return 8
  if(/^(metal|cano|dourado)/.test(name))return id.startsWith('veiculos/')?6:2
  if(id.startsWith('veiculos/')&&/^(vermelho|azul|amarelo|branco|parede|verde)/.test(name))return 3
  return 0
}

export function weather(scene,sun){
  const uniforms={}
  for(const key of ['Day','Wet','Pools','Frequency','Rain','Time','Rough','Kind','Strength','Oil','Capture','Nodes','Faces','Sky','Sun']){
    uniforms['rt'+key]={value:null}
  }
  uniforms.rtSun.value=sun.position
  uniforms.rtCapture.value=false
  const cache=new Map(), originals=new WeakMap()
  function finish(root,id,override=0){
    root.traverse(o=>{
      if(!o.isMesh||!o.material.isMeshStandardMaterial)return
      const m=originals.get(o.material)||o.material
      const kind=classify(m.name,id,override)
      const key=m.uuid+'-'+kind
      if(!cache.has(key)){
        const mat=m.clone(), rough={value:.17}
        mat.emissive=m.emissive
        mat.color=m.color
        mat.customProgramCacheKey=()=>m.customProgramCacheKey()+'-city-weather'
        mat.onBeforeCompile=shader=>{
          m.onBeforeCompile(shader)
          Object.assign(shader.uniforms,uniforms,{rtKind:{value:kind},rtRough:rough})
          shader.fragmentShader=head+shader.fragmentShader.replace('#include <opaque_fragment>',shade+'\n#include <opaque_fragment>')
        }
        originals.set(mat,m)
        cache.set(key,{mat,m,kind,rough})
      }
      o.material=cache.get(key).mat
    })
  }
  function reset(roots){
    for(const root of roots) root.traverse(o=>{if(originals.has(o.material))o.material=originals.get(o.material)})
    for(const {mat} of cache.values())mat.dispose()
    cache.clear()
  }
  const positions=new Float32Array(3600*6)
  const geometry=new T.BufferGeometry()
  const attr=new T.BufferAttribute(positions,3)
  geometry.setAttribute('position',attr)
  const rain=new T.LineSegments(geometry,new T.LineBasicMaterial({transparent:true,opacity:.42,depthWrite:false,color:0xc9e1f7}))
  rain.frustumCulled=false
  rain.visible=false
  scene.add(rain)
  for(let i=0;i<positions.length;i+=6){
    positions[i]=Math.random()*18-9
    positions[i+1]=Math.random()*8
    positions[i+2]=positions[i+5]=Math.random()*14-7
    positions[i+3]=positions[i]+.025
  }
  function tick(dt,values,finishes){
    for(const [key,v] of Object.entries(values))uniforms['rt'+key].value=v
    for(const {mat,m,kind,rough} of cache.values()){
      rough.value=finishes[kind]??values.Rough
      mat.emissiveIntensity=m.emissiveIntensity
      if(kind===9)mat.roughness=.96
      else if(kind!==0&&kind!==7)mat.roughness=rough.value
      else mat.roughness=m.roughness*(1-values.Wet*(kind===7?.72:.18))
    }
    rain.visible=values.Rain>0
    if(!rain.visible)return
    const count=Math.floor(values.Rain*3600)
    geometry.setDrawRange(0,count*2)
    for(let i=0;i<count*6;i+=6){
      positions[i+1]=(positions[i+1]+8-dt*6)%8
      positions[i+4]=positions[i+1]+.14
    }
    attr.needsUpdate=true
  }
  return {finish,reset,tick,rain,uniforms}
}
