# Track E: live models (drag a value, the slide answers)

Owns: `src/live/`, `decks/demo-live/`, `docs/live.md`. Exported through `src/index.ts`.

A slide can hold a small model: inputs a presenter can drag, and everything that follows from them by calculation. "What if the current
doubles?" is answered on the slide, with the real equation, not with a prepared second picture.

## The rule that keeps it deterministic
The picture is a function of (step, time, inputs). A step sets the inputs; that is what stills, inspect and the PDF show. Dragging is live
only and changes the inputs until the next step, which tweens them back to its own values. In manual mode dragging does nothing.

## API
```tsx
const pack = defineModel({
  inputs: { current: { label: 'Charging current', unit: 'A', min: 0, max: 300, step: 5, value: 100 } },
  outputs: ({ current }) => ({ heat: current ** 2 * R }),   // pure; units in the names' metadata
  units: { heat: 'W' },
})
<Model of={pack} steps={{ slow: { current: 100 }, fast: { current: 200 } }}>
  <Slider input="current" />
  <Readout output="heat" />
  <Plot ...><Line data={curve} /></Plot>      // from useModel(pack): { inputs, outputs }
</Model>
```
- `defineModel` checks itself when the file loads: wrong names, a value outside its range or an output that is not a finite number throw an error that names it.
- `useModel(model)` gives typed inputs and outputs to any component, also inside a `Scene` (the 3D heat field reads it).
- `solve(derivative, { y0, t, dt })`: fixed-step RK4 for things that develop in time. Pure, memoised, fast enough to run while dragging.
- `Slider`: large handle (44 px at least on a phone), value and unit always visible, ticks, optional marks with words ("home charger"), and an optional ghost mark at the step's value.
  Keyboard: when focused, arrow keys move it and do not step the deck. Dragging or clicking it never steps the deck. Double click goes back to the step's value.
- `Readout`: big number with unit, sensible rounding (significant figures, no flicker of digits), optional comparison with the step's value ("4x").
- A drag answers within one frame. Only what depends on the model renders again.
- `onModelChange` style subscription in `src/live/` so that the presenter window can mirror and drive the same values later.

## Physics that ships with it (`src/live/thermal.ts`)
Plain functions with units in the doc comment, each tested against a hand calculation or a closed solution: heat in a resistor (Q = I²R), lumped warming
of a body with cooling (m c dT/dt = Q - hA(T - T0)), coolant warming (Q = mdot c dT), melting at constant temperature with latent heat (enthalpy method, so the plateau comes out by itself).
Say in the doc what each one leaves out.

## Demo deck
Five slides, neutral sample data, labelled as sample data: one slider and one number; a temperature curve against time that changes while dragging, with a limit line and the time at which it is crossed;
with and without a melting material, where dragging the amount makes the plateau longer; two inputs; a slider driving a coloured row of cells in 2D (the 3D version comes after the 3D track is merged).
