// node pack.mjs <plain numbers from bake.py> <out.glb>
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import fs from 'node:fs'
await MeshoptEncoder.ready
const [, , from, to] = process.argv, rd = (e, T) => { const b = fs.readFileSync(from + e); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const d = new Document(), buf = d.createBuffer(), acc = (t, a, n) => { const x = d.createAccessor().setType(t).setArray(a).setBuffer(buf); if (n) x.setNormalized(true); return x }
const p = d.createPrimitive().setIndices(acc('SCALAR', rd('.i', Uint32Array))).setAttribute('POSITION', acc('VEC3', rd('.p', Float32Array))).setAttribute('NORMAL', acc('VEC3', rd('.n', Float32Array))).setAttribute('TEXCOORD_0', acc('VEC2', rd('.u', Uint16Array), true))
for (const [n, e] of [['COLOR_0', '.c'], ['_SURF', '.s'], ['_LIGHT', '.l']]) p.setAttribute(n, acc('VEC4', rd(e, Uint8Array), true))
p.setMaterial(d.createMaterial('Trim')); d.createScene().addChild(d.createNode('Trim').setMesh(d.createMesh('Trim').addPrimitive(p)))
await d.transform(reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(POSITION|NORMAL)$/, quantizePosition: 16, quantizeNormal: 10 }))
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
await io.write(to, d); console.log(to, fs.statSync(to).size)
