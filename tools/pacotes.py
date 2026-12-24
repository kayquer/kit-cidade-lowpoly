"""Create self-contained CC0 packs from the current kit. No Blender required."""
import hashlib
import json
from pathlib import Path
import struct
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
catalog = json.loads((root/'models/catalogo.json').read_text(encoding='utf-8'))
variants = json.loads((root/'variants/index.json').read_text(encoding='utf-8'))
rotors = set(json.loads((root/'animated/index.json').read_text(encoding='utf-8')))
output = root/'packs'
output.mkdir(exist_ok=True)


def build(style):
    target = output/f'cidade-br-{style}.zip'
    tmp = target.with_suffix('.tmp')
    manifest = {}
    with ZipFile(tmp, 'w', compression=ZIP_DEFLATED, compresslevel=6) as archive:
        archive.write(root/'LICENSE', 'LICENSE')
        for key, item in catalog.items():
            entry = variants[key]
            source = 'variants/'+style
            if style == 'low':
                source = 'variants/motion' if 'motion' in entry else 'animated' if key in rotors else 'models'
            file = key+'.glb'
            data = (root/source/file).read_bytes()
            length, = struct.unpack_from('<I', data, 12)
            gltf = json.loads(data[20:20+length])
            motion = entry['detail']['motion']
            if bool(gltf.get('animations')) != bool(motion):
                raise ValueError(f'Animation mismatch in {source}/{file}')
            tris = sum(gltf['accessors'][p['indices']]['count']//3
                       for mesh in gltf['meshes'] for p in mesh['primitives'])
            manifest[key] = dict(item, arquivo=file, estilo=style, movimentos=motion,
                                 tris=tris, kb=round(len(data)/1024, 1),
                                 sha256=hashlib.sha256(data).hexdigest())
            archive.writestr(file, data)
        archive.writestr('catalogo.json', json.dumps(manifest, ensure_ascii=False, indent=2))
    with ZipFile(tmp) as archive:
        if len(archive.namelist()) != len(catalog)+2 or archive.testzip():
            raise ValueError(f'Invalid archive: {tmp}')
    tmp.replace(target)
    print(target.name, len(manifest), 'GLBs', target.stat().st_size, 'bytes')


if __name__ == '__main__':
    for style in ['low', 'detail', 'pbr']:
        build(style)
