import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'

const fragment = `
varying vec3 liquidPosition;
uniform float waterClock, rainAmount, lightLevel, reflectLevel;
uniform mat4 waterProjection;
uniform sampler2D reflectedScene;
uniform vec3 waterSun;

float hashWater(vec2 point){
  vec3 q=fract(point.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float eddy(vec2 point){
  vec2 i=floor(point), f=fract(point);
  f=f*f*(3.-2.*f);
  return mix(mix(hashWater(i),hashWater(i+vec2(1,0)),f.x),
             mix(hashWater(i+vec2(0,1)),hashWater(i+vec2(1,1)),f.x),f.y);
}
float poolLight(vec2 p, float t){
  float a=sin(p.x+sin(p.y*.71+t))+cos(p.y+t*.73);
  float b=cos(p.x*.67-p.y*.8+t)+sin(p.y*.6+cos(p.x-t));
  return pow(max(0.,1.-abs(a*b)),9.);
}
vec2 ripple(vec2 p,float t){
  vec2 cell=floor(p);
  vec2 seed=fract(sin(vec2(dot(cell,vec2(17.3,43.7)),dot(cell,vec2(61.5,32.9))))*137.3);
  vec2 d=fract(p)-.5-(seed-.5)*.32;
  float age=fract(t*1.55+seed.x);
  float front=length(d)-age*.34;
  return d/max(length(d),.001)*sin(front*96.)*exp(-380.*front*front)*(1.-age);
}
`

const shade = `
  vec2 p=liquidPosition.xz;
  float t=waterClock;
  #ifdef SPILL
    p.y-=liquidPosition.y;
    p.y-=t*1.38;
  #elif defined(STILL)
    p*=1.65;
    t*=.58;
  #else
    p.y-=t*.23;
  #endif
  float drift=eddy(p*3.4+vec2(t*.15,0.));
  p.x+=drift*.052;
  vec2 slope=vec2(
    sin(15.*p.x+7.*p.y+t+sin(13.*p.y-t))+cos(32.*p.y-9.*p.x+t),
    cos(18.*p.y-6.*p.x+t+sin(9.*p.x+t))+sin(29.*p.x+7.*p.y-t)
  )*.038;
  if(rainAmount>0.) slope+=.23*rainAmount*ripple(liquidPosition.xz*4.,t);
  vec3 n=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
  vec3 viewDir=normalize(vViewPosition);
  vec3 sunDir=normalize(mat3(viewMatrix)*waterSun);
  float fresnel=.17+.78*pow(1.-clamp(dot(n,viewDir),0.,1.),4.);
  vec3 sky=mix(vec3(.11,.24,.38),vec3(.65,.85,1.),lightLevel);
  vec3 reflected=sky;
  #ifdef MIRROR
    vec3 world=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
    vec4 coord=waterProjection*vec4(world,1.);
    vec2 sampleUv=coord.xy/coord.w+slope*.19;
    vec4 mirror=texture2D(reflectedScene,clamp(sampleUv,.001,.999));
    reflected=mix(sky,mirror.rgb,mirror.a);
  #endif
  float sparkle=pow(max(0.,dot(n,normalize(sunDir+viewDir))),150.);
  float lines=poolLight(p*19.,t);
  #ifdef POOL
    outgoingLight+=vec3(.22,.36,.33)*lines*lightLevel;
  #else
    float glitter=pow(eddy(p*vec2(12.,36.)),5.);
    outgoingLight+=vec3(.12,.23,.25)*(glitter+.1*lines)*lightLevel;
    outgoingLight*=.71+.4*drift;
  #endif
  #ifdef SPILL
    vec2 flow=p*vec2(37.,3.5);
    float streak=eddy(flow)*.55+eddy(flow*2.7-vec2(0.,t))*.3+eddy(flow*6.)*.15;
    float foam=smoothstep(.29,.76,streak+.16*(1.-clamp(liquidPosition.y,0.,1.)));
    outgoingLight=mix(outgoingLight,vec3(.83,.96,1.)*lightLevel,foam*.78);
  #else
    outgoingLight=mix(outgoingLight,reflected,clamp(fresnel*reflectLevel,0.,.95));
  #endif
  #ifdef RAPIDS
    vec2 basin=(liquidPosition.xz-vec2(-1.2,.84))*vec2(1.3,2.6);
    float bubbles=.55*eddy(p*18.)+.45*eddy(p*42.+t*.3);
    float froth=1.-smoothstep(.32,1.3,length(basin)+.62-bubbles);
    outgoingLight=mix(outgoingLight,vec3(.9,.99,1.)*lightLevel,froth*smoothstep(.16,.69,bubbles));
  #endif
  outgoingLight+=vec3(1.,.94,.82)*sparkle*lightLevel;
`

// One planar reflection per viewer, at the dominant horizontal surface.
// Smaller tanks on other levels use sky reflections, avoiding recursive passes.
export function waterView(renderer,scene,camera,sun){
  let mirror
  const shared = {
    waterClock:{value:0}, rainAmount:{value:0}, lightLevel:{value:1},
    reflectLevel:{value:1}, waterSun:{value:sun.position},
    waterProjection:{value:new T.Matrix4()}, reflectedScene:{value:null}
  }
  function prepare(root,style){
    if(style==='low') return
    const surfaces = root.children.filter(o=>o.name.startsWith('agua_'))
    const main = surfaces.filter(o=>!o.name.startsWith('agua_queda')).sort((a,b)=>
      b.geometry.attributes.position.count-a.geometry.attributes.position.count)[0]
    for(const o of surfaces){
      const type = o.name.split('_')[1]
      const mat = o.material = o.material.clone()
      const flags = []
      if(type==='piscina') flags.push('POOL')
      if(type==='piscina'||type==='tanque') flags.push('STILL')
      if(type==='queda') flags.push('SPILL')
      if(type==='rio' && surfaces.some(s=>s.name.startsWith('agua_queda')) &&
         o.geometry.attributes.position.getY(0)<.2) flags.push('RAPIDS')
      if(style==='pbr' && main && type!=='queda' &&
         Math.abs(o.geometry.attributes.position.getY(0)-main.geometry.attributes.position.getY(0))<.005){
        flags.push('MIRROR')
        o.userData.reflectWater = true
      }
      mat.customProgramCacheKey = ()=>flags.join('-')+'-water'
      mat.onBeforeCompile = shader=>{
        Object.assign(shader.uniforms,shared)
        shader.vertexShader = 'varying vec3 liquidPosition;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\nliquidPosition=position;')
        shader.fragmentShader = flags.map(f=>'#define '+f+'\n').join('')+fragment+
          shader.fragmentShader.replace('#include <opaque_fragment>',shade+'\n#include <opaque_fragment>')
      }
    }
  }
  function update(root,time,light,rain=false,reflections=true){
    shared.waterClock.value = time
    shared.lightLevel.value = light
    shared.rainAmount.value = Number(rain)
    shared.reflectLevel.value = Number(reflections)
    if(!reflections)return
    const surfaces = []
    root.traverseVisible(o=>{if(o.userData.reflectWater) surfaces.push(o)})
    if(!surfaces.length) return
    if(!mirror){
      mirror = new Reflector(new T.PlaneGeometry(),{textureWidth:512,textureHeight:512,multisample:0,clipBias:.001})
      mirror.rotation.x = -Math.PI/2
      shared.reflectedScene.value = mirror.getRenderTarget().texture
    }
    const base = surfaces[0]
    base.updateWorldMatrix(true,false)
    mirror.position.y = new T.Vector3(0,base.geometry.attributes.position.getY(0),0).applyMatrix4(base.matrixWorld).y
    mirror.updateMatrixWorld()
    camera.updateMatrixWorld()
    if(camera.position.y<=mirror.position.y){
      shared.reflectLevel.value = 0
      return
    }
    for(const o of surfaces) o.visible=false
    try {
      mirror.onBeforeRender(renderer,scene,camera)
      shared.waterProjection.value.copy(mirror.material.uniforms.textureMatrix.value)
        .multiply(mirror.matrixWorld.clone().invert())
    } finally {
      for(const o of surfaces) o.visible=true
    }
  }
  return {prepare,update}
}
