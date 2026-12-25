import {cpSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'

const base = '/kit-cidade-lowpoly/'
mkdirSync('dist/lab',{recursive:true})
for(const dir of ['models','variants','animated','previews','LICENSE']){
  cpSync(dir,'dist/'+dir,{recursive:true})
}
for(const file of ['index.html','cidade.html','app.js','styles.js','water.js','cidade.js','planner.js','studio.js','weather.js','rays.js','cidade.css','route.js','style.css']){
  const source = readFileSync('lab/'+file,'utf8')
  const page = source.replace(/(["'])\/(?=(lab|variants|models|animated|previews|node_modules)\/|")/g,'$1'+base)
    .replaceAll(base+'node_modules/three/',base+'three/')
  writeFileSync('dist/'+(file==='index.html'?'':'lab/')+file,page)
}
for(const file of [
  'LICENSE','build/three.core.js','build/three.module.js',
  ...['objects/Reflector','controls/OrbitControls','loaders/GLTFLoader','exporters/GLTFExporter',
      'utils/SkeletonUtils','utils/BufferGeometryUtils'].map(name=>'examples/jsm/'+name+'.js')
]){
  cpSync('node_modules/three/'+file,'dist/three/'+file)
}
writeFileSync('dist/.nojekyll','')
