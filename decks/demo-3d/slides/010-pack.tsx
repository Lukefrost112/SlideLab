import { buildBatteryPack, defineSlide, PartLabel, Rig, Scene } from 'slidelab'
import { pack } from '../components/pack.ts'

export default defineSlide({
  title: 'The pack',
  steps: ['assembled', 'exploded'],
  master: false,
  component: () => (
    <Scene>
      <Rig rig={pack} object={() => buildBatteryPack()} state={{ assembled: 'assembled', exploded: 'exploded' }} />
      <PartLabel part="lid">Lid</PartLabel>
    </Scene>
  ),
})
