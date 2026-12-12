import { defineSlide, Frame, Scene, useMotion, useStepValue } from 'slidelab'

function Box() {
  const position = useMotion(useStepValue({ left: [-2.5, 0, 0], middle: [0, 0, 0], right: [2.5, 0, 0] } as Record<string, number[]>))
  const turn = useMotion(useStepValue({ left: 0, middle: 0.6, right: 1.2 }))
  return (
    <mesh name="box" position={position as [number, number, number]} rotation={[0.4, turn, 0]}>
      <boxGeometry args={[1.6, 1.6, 1.6]} />
      <meshStandardMaterial color="#38bdf8" />
    </mesh>
  )
}

export default defineSlide({
  title: 'A 3D scene',
  steps: ['left', 'middle', 'right'],
  component: () => (
    <Frame title="A box that moves">
      <Scene camera={{ position: [0, 1.5, 7] }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 5, 4]} intensity={2.2} />
        <Box />
      </Scene>
    </Frame>
  ),
})
