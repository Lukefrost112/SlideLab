import type { Object3D } from 'three'

// Loading a model file. The decoders for compressed files (Draco, Meshopt) come with the app, so this works with no network.

export async function loadModel(url: string): Promise<Object3D> {
  const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }, wrapper, wasm] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/loaders/DRACOLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
    import('three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url'),
    import('three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url'),
  ])
  const draco = new DRACOLoader()
  draco.setDecoderPath({ js: wrapper.default, wasm: wasm.default } as unknown as string)
  const loader = new GLTFLoader()
  loader.setDRACOLoader(draco)
  loader.setMeshoptDecoder(MeshoptDecoder)
  try {
    const gltf = await loader.loadAsync(url)
    return gltf.scene
  } finally {
    draco.dispose()
  }
}
