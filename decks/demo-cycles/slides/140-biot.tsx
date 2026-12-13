import { BiotCheck, defineSlide, Model, Readout, Slider, Stack, useModel } from 'slidelab'
import { biot, SLAB } from '../components/batteryheat.ts'
import { TitledArea } from '../components/TitledArea.tsx'

function Section() {
  const { inputs } = useModel(biot)
  // below 100 W/m2K it is air (natural or fan), above it is liquid
  return <BiotCheck {...SLAB} h={inputs.h} cooling={inputs.h < 100 ? 'air' : 'liquid'} />
}

export default defineSlide({
  title: 'Biot number',
  steps: ['air', 'liquid'],
  master: { section: 'Battery heat' },
  notes: 'Bi equals h times L over k, with L the half thickness of the cell: the distance heat has to travel from the middle to a face. Under 0.1 the temperature across the cell is nearly flat and one number is enough. Over 0.1 the rise inside the cell is too large a share of the whole to ignore. Stronger cooling makes the whole cell colder, middle included: with the same heat the middle stays the same 0.31 K above the surface, but the surface is now so close to the coolant that those 0.31 K are a large part of what is left. The profile is the exact steady solution for even heat generation in a slab.',
  component: () => (
    <TitledArea title="Is one temperature enough?" note="Sample cell 10 mm thick, k = 1 W/(m K), 25 kW/m³ of heat. Bi uses half the thickness, 5 mm. Colours fit each profile" columns="minmax(0,1fr) minmax(0,1.6fr)">
      <Model of={biot} steps={{ air: { h: 15 }, liquid: { h: 250 } }}>
        <Stack gap={4}>
          <Readout output="Bi" size="large" label="Biot number" decimals={3} />
          <Readout output="midRise" size="medium" label="Middle hotter than surface" decimals={2} />
          <Readout output="faceRise" size="medium" label="Surface hotter than coolant" decimals={2} />
          <Slider input="h" ticks={false} />
        </Stack>
        <div style={{ position: 'relative', minHeight: 0 }}><Section /></div>
      </Model>
    </TitledArea>
  ),
})
