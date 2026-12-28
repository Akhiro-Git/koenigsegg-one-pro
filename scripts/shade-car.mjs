// Adds baked shading to the web car. Usage:
//   node scripts/shade-car.mjs plain car.glb plain.glb      uncompressed copy for renders/shade.py
//   node scripts/shade-car.mjs apply car.glb shadeDir       writes the shading back as a vertex attribute
import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
const [mode, file, other] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(file)
const root = doc.getRoot()
if (mode === 'plain') {
  for (const e of root.listExtensionsUsed()) if (/meshopt/i.test(e.extensionName)) e.dispose()
  for (const m of root.listMeshes()) for (const p of m.listPrimitives())
    for (const s of p.listSemantics()) {
      const a = p.getAttribute(s)
      if (!a.getNormalized() && a.getComponentType() === 5126) continue
      const out = new Float32Array(a.getCount() * a.getElementSize()), v = []
      for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); out.set(v.slice(0, a.getElementSize()), i * a.getElementSize()) }
      a.setNormalized(false).setArray(out)
    }
  for (const m of root.listMaterials()) m.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null)
  for (const t of root.listTextures()) t.dispose()
  for (const e of root.listExtensionsUsed()) if (/webp|quant/i.test(e.extensionName)) e.dispose()
  await io.write(other, doc)
} else {
  for (const n of root.listNodes()) {
    if (!n.getMesh()) continue
    const p = n.getMesh().listPrimitives()[0], name = p.getMaterial().getName()
    const data = new Uint8Array(readFileSync(`${other}/${name}.bin`)), count = p.getAttribute('POSITION').getCount()
    if (data.length !== count) throw new Error(`${name}: ${data.length} values for ${count} points`)
    p.setAttribute('_SHADE', doc.createAccessor(`${name}_shade`).setType('SCALAR').setArray(data).setNormalized(true).setBuffer(root.listBuffers()[0]))
  }
  await io.write(file, doc)
}
