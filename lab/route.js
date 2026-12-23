// A rounded rectangle parametrized by distance, including both sidewalks.
export function route(r,distance,offset=0){
  const length = 32+2*Math.PI*r
  let s = ((distance+offset*length)%length+length)%length
  for(const [x,z,dx,dz,n] of [[-5,-3,1,0,10],[5,-3,0,1,6],[5,3,-1,0,10],[-5,3,0,-1,6]]){
    if(s<n) return {x:x+dx*s+dz*r,z:z+dz*s-dx*r,dx,dz}
    s -= n
    if(s<Math.PI*r/2){
      const a = s/r, u = dx*Math.cos(a)-dz*Math.sin(a), v = dz*Math.cos(a)+dx*Math.sin(a)
      return {x:x+n*dx+r*v,z:z+n*dz-r*u,dx:u,dz:v}
    }
    s -= Math.PI*r/2
  }
}
