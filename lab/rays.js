import * as T from 'three'

// World-space triangles at shutter time, including morph targets and moving actors.
// Threaded BVH: a miss skips the entire subtree, no shader stack required.
export function buildRays(roots,maxSize){
  const meshes=[]
  let count=0
  for(const root of roots){
    root.updateWorldMatrix(true,true)
    root.traverseVisible(o=>{
      if(!o.isMesh||!o.material.visible) return
      meshes.push(o)
      count+=(o.geometry.index||o.geometry.attributes.position).count/3
    })
  }
  const width=Math.min(2048,maxSize)
  if(!count||count>650000||count*3>width*maxSize) throw Error('Cena fora do limite de captura. Reduza os detalhes ou use a foto normal.')
  const storage=n=>new Float32Array(Math.ceil(n/width)*width*4)
  const faces=storage(count*3), nodes=storage(count*2)
  const centers=new Float32Array(count*3)
  const ids=new Uint32Array(count)
  let t=0
  const v=new T.Vector3()
  for(const mesh of meshes){
    const g=mesh.geometry, m=mesh.material
    const color=m.color.clone().multiplyScalar(.78).add(m.emissive.clone().multiplyScalar(m.emissiveIntensity))
    const n=(g.index||g.attributes.position).count
    for(let i=0;i<n;i+=3,t++){
      ids[t]=t
      for(let j=0;j<3;j++){
        mesh.getVertexPosition(g.index?g.index.getX(i+j):i+j,v).applyMatrix4(mesh.matrixWorld)
        const offset=t*12+4*j
        v.toArray(faces,offset)
        faces[offset+3]=j===0?color.r:j===1?color.g:color.b
        for(let k=0;k<3;k++) centers[t*3+k]+=faces[offset+k]/3
      }
    }
  }
  let cursor=0
  function split(start,end){
    const offset=cursor++*8
    for(let k=0;k<3;k++){
      nodes[offset+k]=Infinity
      nodes[offset+4+k]=-Infinity
    }
    for(let i=start;i<end;i++){
      const f=ids[i]*12
      for(let k=0;k<3;k++){
        nodes[offset+k]=Math.min(nodes[offset+k],faces[f+k],faces[f+4+k],faces[f+8+k])
        nodes[offset+4+k]=Math.max(nodes[offset+4+k],faces[f+k],faces[f+4+k],faces[f+8+k])
      }
    }
    if(end-start>4){
      let axis=0
      for(let k=1;k<3;k++) if(nodes[offset+4+k]-nodes[offset+k]>nodes[offset+4+axis]-nodes[offset+axis]) axis=k
      const mid=(start+end)>>1
      // Median partition keeps coincident surfaces balanced.
      let lo=start,hi=end-1
      while(lo<hi){
        const pivot=centers[ids[(lo+hi)>>1]*3+axis]
        let a=lo,b=hi
        while(a<=b){
          while(centers[ids[a]*3+axis]<pivot) a++
          while(centers[ids[b]*3+axis]>pivot) b--
          if(a<=b){const tmp=ids[a];ids[a++]=ids[b];ids[b--]=tmp}
        }
        if(mid<=b) hi=b
        else if(mid>=a) lo=a
        else break
      }
      split(start,mid)
      split(mid,end)
    }else{
      nodes[offset+7]=start*5+end-start
    }
    nodes[offset+3]=cursor
  }
  split(0,count)
  const sorted=storage(count*3)
  for(let i=0;i<count;i++) sorted.set(faces.subarray(ids[i]*12,ids[i]*12+12),i*12)
  function texture(data){
    const tex=new T.DataTexture(data,width,data.length/(4*width),T.RGBAFormat,T.FloatType)
    tex.needsUpdate=true
    return tex
  }
  return {tree:texture(nodes.slice(0,Math.ceil(cursor*2/width)*width*4)),faces:texture(sorted),count}
}

export const traceShader=`
uniform highp sampler2D rtNodes, rtFaces;
uniform bool rtCapture;
vec4 rtRead(highp sampler2D tex,int i){
  int w=textureSize(tex,0).x;
  return texelFetch(tex,ivec2(i%w,i/w),0);
}
vec3 traceCity(vec3 ro,vec3 rd,vec3 skyColor){
  vec3 inv=1./(rd+vec3(.0000001));
  float nearest=60.;
  vec3 result=skyColor;
  int node=0, stop=int(rtRead(rtNodes,0).w);
  for(int stepId=0;stepId<1400;stepId++){
    if(node>=stop)break;
    vec4 a=rtRead(rtNodes,2*node),b=rtRead(rtNodes,2*node+1);
    vec3 p=(a.xyz-.00005-ro)*inv,q=(b.xyz+.00005-ro)*inv;
    vec3 l=min(p,q),h=max(p,q);
    if(max(max(l.x,l.y),max(l.z,0.))>min(min(h.x,h.y),min(h.z,nearest))){
      node=int(a.w);
      continue;
    }
    node++;
    int code=int(b.w);
    if(code==0)continue;
    for(int j=0;j<4;j++){
      if(j>=code%5)break;
      int k=(code/5+j)*3;
      vec4 A=rtRead(rtFaces,k),B=rtRead(rtFaces,k+1),C=rtRead(rtFaces,k+2);
      vec3 u=B.xyz-A.xyz,v=C.xyz-A.xyz,r=ro-A.xyz,s=cross(rd,v);
      float det=dot(u,s);
      if(abs(det)<1e-9)continue;
      vec3 bary=vec3(dot(r,s),dot(rd,cross(r,u)),dot(v,cross(r,u)))/det;
      if(min(bary.x,bary.y)<0.||bary.x+bary.y>1.||bary.z<.001||bary.z>=nearest)continue;
      nearest=bary.z;
      vec3 n=normalize(cross(u,v))*sign(det);
      vec3 c=vec3(A.w,B.w,C.w);
      result=c*(.18+rtDay*(.45+max(0.,dot(n,normalize(rtSun)))))+max(c-.8,0.)*(1.-rtDay);
    }
  }
  return result;
}
`
