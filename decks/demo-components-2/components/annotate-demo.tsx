import { Annotate, Columns, Kicker, Slide, Stack, Stat, Title } from 'slidelab'
import { CellCutaway } from './CellCutaway.tsx'

// Positions are fractions of the 400 x 500 drawing in CellCutaway.
export function AnnotateDemo() {
  return (
    <Slide tone="dark" gap={2}>
      {/* the title sits in the corner, over the empty top-left of the left label column, so the picture can use the whole height */}
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--content-top)', width: 520, zIndex: 2 }}><Title size="heading">Five parts in one can</Title></div>
      <Annotate
        ratio={0.8}
        solo
        title="Cut through a cylindrical cell, with its parts named"
        callouts={[
          { x: 0.5, y: 0.06, title: 'Positive cap', text: 'Where the current leaves', side: 'right', at: 'cap' },
          { x: 0.72, y: 0.15, title: 'Vent', text: 'Opens if the pressure climbs', side: 'right', at: 'vent' },
          { x: 0.4, y: 0.55, title: 'Electrode roll', text: 'Two sheets wound into a spiral', side: 'left', at: 'roll' },
          { x: 0.5, y: 0.7, title: 'Centre pin', text: 'Keeps the winding round', side: 'right', at: 'pin' },
          { x: 0.25, y: 0.85, title: 'Steel can', text: 'Holds it all, and is the negative side', side: 'left', at: 'can' },
        ]}
      >
        <CellCutaway />
      </Annotate>
    </Slide>
  )
}

export function AnnotateNumbersDemo() {
  return (
    <Slide>
      <Columns cols="1:1.5" gap={5} grow align="stretch">
        <Stack gap={4}>
          <Kicker>Anatomy</Kicker>
          <Title size="heading">Read it by number</Title>
          <Stat value={65} unit="mm" size="large" label="long: a common cylindrical size" />
        </Stack>
        <Annotate
          style="numbers"
          ratio={0.8}
          title="Cut through a cylindrical cell with four numbered parts"
          callouts={[
            { x: 0.5, y: 0.06, text: 'Positive cap', at: 'one' },
            { x: 0.72, y: 0.15, text: 'Vent disc', at: 'two' },
            { x: 0.4, y: 0.55, text: 'Electrode roll', at: 'three' },
            { x: 0.42, y: 0.62, text: 'Separator between the sheets', at: 'four' },
          ]}
        >
          <CellCutaway />
        </Annotate>
      </Columns>
    </Slide>
  )
}
