# Thermodynamic cycles

Machines that run, a circuit that runs, and property diagrams drawn from real fluid data. Import everything from `slidelab`. Demo deck: `decks/demo-cycles/` (`npx lab inspect demo-cycles/<slide> --all-steps`).

Sample numbers in a deck are either read from the property tables or labelled as sample data on the slide.

**Colour has two meanings, kept apart, and the fluid can show either.** By default the *fluid* shows its phase: blue (liquid) through violet and pink (mixture) to orange (vapour); cool vapour is pale, hot vapour deep and red. Everybody reads blue as cold, so a talk about temperature should say `color="temperature"` on the `Loop`: the pipes and tubes then use the theme's sequential heat ramp on a fixed scale (`tempScale`, default -20 to 80 degC, dark is cool), and the condenser shows its plateau at the condensing temperature. A small key (`legend`, on by default) says which of the two is in use. *Energy* (heat arrows, work arrows, the travelling marker) uses the theme accents: amber for heat, teal for work. Temperature of air uses the theme's sequential ramp.

**Motion** comes from the lab clock and from step values. Speeds are props (`speed`, `opening`) that take a number, or a record keyed by step (tweened). A number that changes while somebody drags a slider is used as it is, so the picture answers at once. When a speed changes, the angle carries on from where it was (no jump). A still (inspect, PDF) shows the machine at 2 s of ambient time with the values of its step.

## Property data

`fluid(name)`: `water`, `R134a`, `R1234yf`, `R290` (propane), `R744` (CO2). Tables are made by `lab/data/make-tables.py` with CoolProp 8.1.0 (open source, https://coolprop.org) and checked into `src/cycles/tables/` as TypeScript. Equations of state: water IAPWS-95 (Wagner and Pruss 2002), R134a Tillner-Roth and Baehr 1994, R1234yf Lemmon and Akasaka 2022, R290 Lemmon et al. 2009, R744 Span and Wagner 1996. Reference state: refrigerants IIR (h = 200 kJ/kg, s = 1 kJ/kg K for saturated liquid at 0 degC), water IAPWS (u = s = 0 at the triple point). Run `uv run --with CoolProp python lab/data/make-tables.py` to make them again.

Method: saturation line on a temperature grid; single phase on a grid of ln(p) by distance from the saturation line (so the dome edge is exact), cubic interpolation. Error against CoolProp, measured by `tests/unit/cycles-fluids.test.ts` on random points: enthalpy within 0.6 kJ/kg (typically 0.1; the worst case is liquid below 1 bar), entropy within 2.5 J/(kg K), saturation pressure within 0.2 %. Not in the tables: transport properties, the critical region (pressures above 97 % of critical), liquids colder than the table's lowest temperature.

SI inside (Pa, K, J/kg, J/(kg K), m3/kg).

```ts
const f = fluid('R1234yf')
f.satT(K)        // { p, hf, hg, sf, sg, vf, vg } at a temperature
f.satP(Pa)       // saturation temperature
f.pT(Pa, K)      // a single-phase state: { p, T, h, s, v, x, phase }
f.ph(Pa, h)  f.ps(Pa, s)  f.Tx(K, x)  f.px(Pa, x)    // any state from two properties
```

Anything outside the tables throws `OutOfRange` with a message that says which limit.

## refrigeration
The four states, the heats, the work and the COP of a vapour-compression cycle. Checked on every call: the first law closes, entropy is not destroyed in the compressor or the valve, and the COP stays under the Carnot COP of the mean temperatures at which heat is taken and given. It throws `CycleError` with words for: evaporating at or above condensing, condensing above the critical temperature ("transcritical ... not supported", which is every R744 cycle that rejects heat above 31 degC), a discharge hotter than the tables, bad numbers.

```ts
const c = refrigeration({ fluid: 'R1234yf', evaporating: -5, condensing: 50, superheat: 5, subcooling: 5, efficiency: 0.7, massFlow: 0.02 })
c.states        // [1 compressor in, 2 discharge, 3 condenser out, 4 valve out], each a State with n
c.copHeating, c.copCooling, c.qCond, c.qEvap, c.work   // W
c.carnotHeating // between the dew-point temperatures; c.checks has the margins
```
| Prop | Meaning |
|---|---|
| `fluid` | name, as for `fluid()` |
| `evaporating`, `condensing` | dew-point temperatures, degC |
| `superheat`, `subcooling` | K, default 5 |
| `efficiency` | isentropic efficiency of the compressor, 0 to 1, default 0.7 |
| `massFlow` | kg/s, default 0.02 |

Leaves out: pressure drop in pipes and heat exchangers, motor efficiency, oil, heat loss.

`cabinCooling({ outdoor, load, cabin })` is the same circuit run as an air conditioner (evaporator takes `load` W from the cabin, the condenser rejects it plus the compressor's work outdoors), used for the summer case. `airSourceHeatPump({ outdoor, heat, ... })` is the same cycle as a function of the weather: the refrigerant evaporates `approach` (10 K) below the outdoor air, the mass flow is chosen so that the condenser gives exactly `heat` W, and the compressor efficiency falls with the pressure ratio (a placeholder shape, say so on the slide).

## Machines
`Compressor` (electric scroll), `Condenser`, `Evaporator` (finned-tube coils), `ExpansionValve` (needle valve with stepper). Each has two looks, `symbol` (the schematic sign) and `cutaway` (what is inside, moving). All are drawn in a 400 by 300 box from simple shapes in theme tokens, and are crisp from 80 to 900 px. They have no text of their own: labels belong to the slide.

```tsx
<Compressor look={{ signs: 'symbol', inside: 'cutaway' }} speed={{ signs: 0, inside: 1 }} />
```
A `look` keyed by step grows the sign into the cutaway. Not for: showing numbers (use `Loop`).

| Prop | Meaning |
|---|---|
| `look` | `cutaway` (default) or `symbol`, or per step |
| `speed` | 0 to 1: how fast it runs; 0 holds still. Per step or a number |
| `opening` | ExpansionValve only: 0 closed to 1 open (default 0.5); the needle lifts and the flash bubbles follow |
| `fluidIn`, `fluidOut` | `{ x: vapour fraction 0..1, t: heat 0..1 }`: colours of the fluid where it enters and leaves. Default: what is normal for that machine |
| `x, y, width, height` | when placed inside another SVG |

What moves: compressor: the moving scroll orbits (the walls touch at their closest, gas pockets shrink towards the centre, colour goes from cool at the rim to hot at the centre, the rotor turns); evaporator: the tube turns from blue to orange and bubbles grow along it, air cools as it crosses the fins; condenser: the other way round with drops forming; valve: liquid is squeezed through the gap round the needle and flashes into bubbles. Ports have names and positions in box units (`COMPRESSOR_PORTS` and so on in the machine files): compressor `in` top (60, 0), `out` left (0, 230); condenser `in` right (400, 230), `out` top (60, 0); valve `in` bottom (60, 300), `out` right (400, 95); evaporator `in` left (0, 95), `out` bottom (60, 300).

PDF: the cutaway at poster time, as a picture.

## Loop
The circuit. Four machines on a 2 by 2 grid, the high-pressure side on the left, the low-pressure side on the right, the fluid running clockwise from the valve. Pipes between the ports, coloured by the state of the fluid; numbered state points; heat and work arrows with values; a marker that runs round once in eight seconds.

```tsx
<Loop cycle={c} focus={{ signs: 'none', zoom: 'compressor', run: 'all' }} points="values" marker={{ run: true }} />
```
| Prop | Meaning |
|---|---|
| `cycle` | a `refrigeration()` result (required) |
| `focus` | one machine (`compressor`, `condenser`, `valve`, `evaporator`) grows into its cutaway while the others step back to signs; `all`, `none`. Per step |
| `mode` | `heating` or `cooling`: swaps which side is the cabin, changes the words and heat arrows. Per step. In a real car a four-way valve does this; here the fluid does not change direction |
| `points` | `none`, `numbers` (default), `values` (temperature and pressure). Per step |
| `energy` | heat and work arrows with kW (default true). Per step |
| `marker` | the dot. Per step |
| `color` | `phase` (default) or `temperature`: what the colour of the fluid shows |
| `tempScale` | `[cool, hot]` degC for `color="temperature"`, default `[-20, 80]`; fixed, so colours stay comparable while a slider moves |
| `legend` | the colour key at the left edge: liquid, mixture, vapour, or the temperature bar. Default true |
| `speed` | 0 to 1 |

The machines are sized by the height; the gap between the two columns grows so the circuit fills the width (up to about 2.4 times the width of one machine). All text is 28 px; give it about 1700 by 800 px with the arrows, 900 by 800 without (`energy={false}`).

## PropertyPlot
A property diagram with the saturation dome drawn from the fluid's data (liquid edge blue, vapour edge orange, the same colours as the pipes), the cycle on it with the Loop's state numbers, and a marker that runs round at the same moment as the Loop's.

```tsx
<PropertyPlot cycle={c} kind="ph" show={{ dome: 'dome', cycle: 'cycle' }} energy={{ run: true }} domain={{ x: [150, 500], y: [1, 20] }} marker />
```
| Prop | Meaning |
|---|---|
| `kind` | `ph` (log pressure against enthalpy, default), `ts`, `pv` |
| `show` | `dome`, or `cycle` (draws itself once round when its step arrives). Per step |
| `energy` | bars under a `ph` plot: heat in, work, heat out, as lengths on the enthalpy axis; COP is the ratio of two of them. Per step |
| `ideal` | dashed isentropic compression beside the real one |
| `isotherms`, `quality` | lines of constant temperature (degC) and vapour fraction |
| `labels`, `regions` | names of the four processes; the words liquid and vapour (both default true) |
| `domain` | `{ x, y }` in plot units. Fix it when a slider moves the cycle, or the axes will jump when the rounded window changes |

Compression is drawn along the isentropic curve stretched by the efficiency, so it really is hotter than ideal. PDF: the settled picture.

## Live: outdoor temperature
Use with `defineModel` (see `docs/live.md`). The demo deck's `components/heatpump.ts` shows the shape: one input, `outputs` calls `airSourceHeatPump`, a component reads `useModel` and hands the cycle to `PropertyPlot` or `Loop`. Slide `030-cop` and `040-curve` use it.

## Checks
`npx vitest run tests/unit/cycles-*.test.ts`. Reference points used, with where they come from:
- R134a: Tsat at 1 MPa is 39.37 degC, hfg at 0 degC is 198.6 kJ/kg and p = 292.8 kPa (IIR hf = 200, hg = 398.6); the ideal cycle between 0.14 and 0.8 MPa has COP 3.97 and enthalpies 239.16, 275.39, 95.47 kJ/kg in the ASHRAE zero of the textbook table (Cengel and Boles, Thermodynamics), compared as differences.
- Water: 99.97 degC and hfg = 2256.5 kJ/kg at 101.325 kPa; superheated steam at 1 MPa and 300 degC has h = 3051.6 kJ/kg and s = 7.1246 kJ/kg K (IAPWS-95 steam tables).
- CO2 vapour pressure at 0 degC is 3485 kPa; propane boils at -42.1 degC and R1234yf at -29.5 degC at 1 atm; critical temperatures 101.06, 30.98, 373.95 degC.
- Random points against CoolProp for every fluid (saturation, single phase, isentropic).
- First law closes, COP below Carnot, entropy rises, the valve is isenthalpic, the ideal compression is at constant entropy, the dome is closed at the critical point, and impossible input is refused.

## Known limits
Tables are loaded with the rest of the library (about 0.5 MB source for five fluids). The four-way valve, piston and centrifugal compressors, turbine, nozzle and the other machines of the spec are not drawn yet.
