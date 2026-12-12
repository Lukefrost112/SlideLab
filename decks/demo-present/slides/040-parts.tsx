import { defineSlide, Frame, Scene } from 'slidelab'

// Two named boxes: a comment or a pointer can name the part under the cursor.
export default defineSlide({
  title: 'Two parts',
  master: { section: 'Scene' },
  component: () => (
    <Frame title="Two named parts">
      <div style={{ position: 'absolute', inset: 0 }}>
        <Scene camera={{ position: [0, 0, 11] }}>
          <ambientLight intensity={0.7} />
          <directionalLight position={[3, 5, 6]} intensity={2} />
          <mesh name="left-box" position={[-3, 0, 0]}>
            <boxGeometry args={[2.4, 2.4, 2.4]} />
            <meshStandardMaterial color="#38bdf8" />
          </mesh>
          <mesh name="right-box" position={[3, 0, 0]}>
            <boxGeometry args={[2.4, 2.4, 2.4]} />
            <meshStandardMaterial color="#fb923c" />
          </mesh>
        </Scene>
      </div>
    </Frame>
  ),
})
