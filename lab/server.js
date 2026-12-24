import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'

const mime = { js:'text/javascript', html:'text/html', css:'text/css', glb:'model/gltf-binary', json:'application/json', jpg:'image/jpeg', png:'image/png' }
const root = new URL('../', import.meta.url)
export const server = createServer(async (req,res) => {
  try {
    const path = new URL(req.url,'http://localhost').pathname
    const file = path === '/' ? '/lab/index.html' : path
    const type = mime[file.split('.').pop()]
    if (!type || !/^\/(lab|variants|models|animated|previews|node_modules\/three\/(build|examples\/jsm))\/[\w./-]+$/.test(file) || file.includes('..')) throw Error()
    const body = await readFile(new URL(file.slice(1), root))
    res.writeHead(200,{'Content-Type':type}).end(body)
  } catch { res.writeHead(404).end() }
})
if (process.argv[1]?.endsWith('server.js')) {
  server.listen(Number(process.env.PORT || 4185),'127.0.0.1',() => console.log('http://127.0.0.1:'+server.address().port))
}
