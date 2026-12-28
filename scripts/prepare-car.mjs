// Builds the web version of the car. Usage: node scripts/prepare-car.mjs src.glb texturesDir out.glb
import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, flatten, join, meshopt, prune, simplifyPrimitive, transformPrimitive, unpartition, weldPrimitive, clearNodeTransform } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [src, tex, out] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(src)
const root = doc.getRoot()
const KEY = { Body: 'body', Seats: 'seats', Rims: 'rims', InCarbonFiber: 'carbon_in', OutCarbonFiber: 'carbon_out', DiskBrake: 'brakes', Cockpit: 'cockpit', Steel: 'steel' }
const KEEP = { DiskBrake: 0.2, Steel: 0.45, Tyre: 0.6, Seats: 0.7, Base: 0.4, Grills: 0.6 } // share of triangles kept

const webp = async (img, size, quality) => sharp(img).resize(size, size).webp({ quality }).toBuffer()
for (const m of root.listMaterials()) {
  const part = m.getName().replace(/^KOP_|_Shd$/g, '')
  const name = KEY[part]
  const size = ['Body', 'OutCarbonFiber'].includes(part) ? 2048 : part === 'Rims' ? 1024 : 768
  m.setName(part)
  const slots = { base: m.getBaseColorTexture(), mr: m.getMetallicRoughnessTexture(), normal: m.getNormalTexture() }
  for (const [slot, t] of Object.entries(slots)) {
    if (!t) continue
    let img = name ? readFileSync(`${tex}/${name}_${slot}.png`) : t.getImage()
    if (name && slot === 'base' && m.getAlphaMode() === 'BLEND') {
      // the healed maps are opaque, so bring back the original transparency (windows, lamp covers)
      const raw = (i) => sharp(i).ensureAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
      const [healed, original] = await Promise.all([raw(img), raw(t.getImage())])
      if (healed.data.length !== original.data.length) throw new Error(`${name}: texture sizes differ`)
      for (let i = 3; i < healed.data.length; i += 4) healed.data[i] = original.data[i]
      img = await sharp(healed.data, { raw: healed.info }).png().toBuffer()
    }
    t.setImage(await webp(img, size, slot === 'normal' ? 88 : 82)).setMimeType('image/webp')
  }
  if (name) {
    // the paint and accent mask travels in the occlusion slot; the app moves it to its own uniform
    const mask = doc.createTexture(`${name}_mask`).setImage(await webp(readFileSync(`${tex}/${name}_mask.png`), size, 90)).setMimeType('image/webp')
    m.setOcclusionTexture(mask)
  }
  if (m.getEmissiveTexture() && part === 'Steel') m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0])
}
const { EXTTextureWebP } = await import('@gltf-transform/extensions')
doc.createExtension(EXTTextureWebP).setRequired(true)

for (const node of root.listNodes()) if (node.getMesh()) clearNodeTransform(node)
await doc.transform(flatten())
for (const mesh of root.listMeshes())
  for (const p of mesh.listPrimitives()) {
    const part = p.getMaterial().getName()
    p.setAttribute('TANGENT', null)
    if (part === 'Seats') {
      // drop the crest on the nose, which belongs to this mesh
      const pos = p.getAttribute('POSITION'), idx = p.getIndices(), v = [0, 0, 0], kept = []
      let max = 0
      for (let i = 0; i < pos.getCount(); i++) max = Math.max(max, pos.getElement(i, v)[2])
      const cut = max * 0.9
      for (let i = 0; i < idx.getCount(); i += 3) {
        const t = [0, 1, 2].map((k) => idx.getScalar(i + k))
        if (pos.getElement(t[0], v)[2] < cut) kept.push(...t)
      }
      idx.setArray(new Uint32Array(kept))
      console.log('crest triangles removed', (idx.getCount(), (p.getIndices().getCount())))
    }
    weldPrimitive(p)
    if (KEEP[part]) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: KEEP[part], error: 0.0015 })
  }
await doc.transform(dedup(), join(), prune(), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
let tris = 0
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) tris += p.getIndices().getCount() / 3
await io.write(out, doc)
console.log('triangles', tris, 'nodes', root.listNodes().map((n) => n.getName()).length)
