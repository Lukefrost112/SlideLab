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
| `legend` | the colour key: liquid, mixture, vapour, or the temperature bar. At the left edge when the energy arrows are shown, in a row under the circuit when `energy={false}` (so the circuit then fills the width). Default true |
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

## Power machines
`Turbine` (axial steam turbine, four stages, casing and hub widen along the flow), `Pump` (centrifugal: spiral volute, seven curved vanes), `Boiler` (water-tube boiler with steam drum, flames, a tube where bubbles appear), `HeatExchanger` (counterflow, see below), `Nozzle` (converging-diverging, see below). Same rules as the machines above: 400 by 300 box (the `Pump` and `Boiler` use their own port lists), no text of their own, `look`, `speed` and `x, y, width, height` props, theme tokens only. Not for: showing numbers (use a slide readout next to them) or a drawing that must match one real machine (they are generic).

```tsx
<Turbine speed={{ run: 1 }} />   <Pump />   <Boiler />
```
Ports: turbine `in` (0, 150), `out` (400, 150); pump `in` (0, 150), `out` (250, 0); boiler `in` (0, 214), `out` (300, 0). What moves: turbine rotor stripes and streaks along the flow; pump vanes turn, fluid streaks follow the volute; boiler flames flicker and bubbles rise in the tube. PDF: the picture at poster time. Slide `080-power-machines`.

## Nozzle
Maths in `gasdynamics.ts`: isentropic flow of an ideal gas (`AIR`, `STEAM_IDEAL`; constant k and R). `nozzleFlow({ gas?, p0, T0, inletToThroat?, exitToThroat?, throatArea?, throatAt?, throatMach? })` (p0 in Pa, T0 in K) returns `points` along the nozzle (radius, Mach, T, p, speed, density), `massFlow`, `exit`, `choked`, `energyResidual`. Also `machFromAreaRatio`, `tempRatio`, `pressureRatio`, `densityRatio`, `areaRatio`, `chokedFlux`. A throat Mach below 1 gives a venturi (the flow does not reach sound speed). Refused with a clear message: negative pressure or temperature, exit smaller than throat, k at or below 1. Tested against the k = 1.4 gas tables: M = 1 gives T/T0 0.8333, p/p0 0.5283; M = 2 gives 0.5556, 0.1278, A/A* 1.6875; M = 3 gives p/p0 0.02722; mass flow and energy are the same at every section.

The picture: `<Nozzle flow={flow} />`, gas coloured by T/T0 on the heat ramp (hot pale at the inlet, cold dark at the exit), streaks travelling at the real local speed. Without `flow` it draws a default Mach 2 nozzle. Not for: shocks in the nozzle (no shock is modelled: an exit pressure that does not match is not handled), real gas, friction. Slide `070-nozzle` has the exit-area slider.

## Heat exchanger
`exchanger({ hot: { T, C }, cold: { T, C }, UA, arrangement })` (T in degC, C = mass flow times cp, W/K; `arrangement` `counter` or `parallel`) gives `heat`, `effectiveness`, `NTU`, `hotOut`, `coldOut`, `lmtd`, and `profile` (temperature of both streams along the length, exact exponential solution). Tested: energy balance, UA times LMTD equals the heat, balanced counterflow gives eps = NTU/(1+NTU), parallel flow tends to 0.5, counterflow beats parallel, and in counterflow the cold stream can leave hotter than the hot one leaves. Refused: negative C or UA, hot stream not hotter than cold.

`<HeatExchanger exchanger={x} />` draws both streams coloured slice by slice with their local temperature and arrows through the wall that grow with the local temperature difference. Slide `090-exchanger`: sliders for UA with the profile plot beside it. Limits: constant UA and C, no pressure drop, no phase change.

## Steam cycle
`rankine({ fluid, boilerBar, condenserBar, inletTemp?, turbineEfficiency, pumpEfficiency, massFlow })` gives `states` (1 pump in, 2 pump out, 3 turbine in, 4 turbine out), `turbineWork`, `pumpWork`, `netWork`, `heatIn`, `heatOut`, `efficiency`, `backWorkRatio`, `exitQuality`, `carnot`, `checks`. Without `inletTemp` the steam is saturated at the boiler. Throws `CycleError` in words: condenser pressure not below boiler pressure, temperature not above boiling, pressure above critical, and so on. Tested against the textbook ideal cycle at 3 MPa, 350 degC, 75 kPa (h1 384.4, pump work 3.03, h3 3116.1, x4 0.886, efficiency 26 %); first law closes, efficiency below Carnot, real below ideal, higher boiler pressure and lower condenser pressure raise it.

`<RankinePlot cycle={c} ideal marker domain={{ x: [0, 10], y: [0, 600] }} />` is the temperature-entropy diagram with the dome from the data, the cycle drawing itself once round, the shaded area (net work per kilogram), the dashed ideal expansion, and badges 1 to 4 (1 and 2 are nearly the same point; their badges stand apart with a leader line). Props: `cycle`, `show` (`dome` or `cycle`, per step), `ideal`, `labels`, `marker`, `domain`, `width`, `height`, `title`. Fix `domain` when a slider moves the cycle. Slide `100-steam`.

## Engine cycles (maths only)
`airStandard({ kind: 'otto' | 'diesel', compressionRatio, maxTemp, inletTemp?, inletBar? })` and `brayton({ pressureRatio, maxTemp, inletTemp? })`: ideal-gas, reversible, constant specific heats. They give states, `qIn`, `qOut`, `work`, `efficiency`, `mep` and the process points on a p-v diagram (Otto, Diesel), or temperatures, work of compressor and turbine, `backWorkRatio` (Brayton). Tested: Otto r = 8 gives 56.5 %, Diesel r = 18 and cut-off ratio 2 gives 63.2 %, Brayton at pressure ratio 8 gives 44.8 %; the loop area on p-v equals the net work; efficiency below Carnot; impossible input refused (compression ratio outside 2 to 30, no room to add heat, cut-off past the bottom of the stroke). There is no drawing for them yet: plot `processes` with the `Plot` component, as slide `090-exchanger` does for its profile.

## ThermalSystem
How the coolant circuits of an electric car connect: parts (battery, motor and electronics, cabin, radiator, chiller, electric heater, a heat pump circuit as a block next to the chiller), a pump on every branch, and one many-way valve in the middle. A mode says which branches the valve joins; the joined loops are coloured and flowing, everything else is dimmed, and the valve rotor turns to the angle of the mode. Use it to explain which circuit does what in a situation. Not for: sizing real circuits (the numbers are what you give it).

```tsx
<ThermalSystem mode={{ warm: 'warm-battery', chill: 'chiller', cold: 'cold-start' }} />
```
Step ids go to mode ids; with no `system` it draws `SAMPLE_SYSTEM` (modes: `warm-battery`, `chiller`, `radiator`, `cabin-heat`, `cold-start`). Slide `110-thermal` has one step per mode and takes the caption from the mode's label.

| Prop | Meaning |
|---|---|
| `system` | `{ parts, modes }` (below). Default `SAMPLE_SYSTEM` |
| `mode` | a mode id, or `{ stepId: modeId }`. Default: the first mode |
| `speed` | 0 to 1, flow speed |
| `width, height, title` | as for the other plots |

Define your own modes as data:
```ts
const system: ThermalSystemDef = {
  parts: [{ id: 'battery', label: 'Battery', kind: 'battery', angle: 270 }, { id: 'motor', label: 'Motor', kind: 'motor', angle: 90 }],
  modes: [{ id: 'warm', label: 'Warm the battery', valve: 0, joins: [['motor', 'battery'], ['battery', 'motor']], heat: { motor: 1500, battery: -1500 } }],
}
```
`kind` is `battery`, `motor`, `cabin`, `radiator`, `chiller` or `heater` (the glyph); `angle` is where the branch leaves the valve, degrees clockwise from up. `joins` are `[from, to]`: the outlet of `from` flows into the inlet of `to`. `heat` is W into the coolant (positive, "gives") or out of it (negative, "takes"). `heatPump: { qIn, work, qOut }` draws the block with its three arrows. Use at most six parts around one valve, at most four loops at once.

Checks, run before anything is drawn (`checkSystem`, `loopsOf`; they throw `ThermalError` that names the mode and the part): every joined branch has an outlet that goes somewhere and an inlet that something feeds, no port is used twice, every loop closes, heat in equals heat out in every loop (within 1 W), a part with heat is in a loop, the heat pump gives away exactly what it takes in plus its work, and the chiller takes exactly what the heat pump takes in. All sample values are invented. Limits: steady state only, no temperatures, no pump power, no pressure drop; a mode shows the final picture, the valve moves but the coolant temperature does not change over time. PDF: the picture of the step.

## PumpCurve
A pump pushes coolant through a channel. `pumpCurve({ shutoffKPa, maxFlow, dropKPa, atFlow, widthMm, refWidthMm, flow, efficiency })` (L/min, kPa, W) gives the channel constant `k` (drop = k Q^2, turbulent), the operating point where pump curve `dp0 (1 - (Q/Qmax)^2)` meets the channel curve, and at the asked `flow`: `drop`, `hydraulicW`, `electricW` = flow x drop / efficiency, and whether the pump can do it (`feasible`). `doublingFactor` is the power at twice the flow over the power now: 8. Channel width: the drop at the same flow goes with 1/width^2 (fixed height). Refused: anything not above zero, efficiency above 1.

```tsx
<PumpCurve flow={inputs.flow} widthMm={inputs.widthMm} doubled domain={{ x: [0, 40], y: [0, 80] }} />
```
It draws both curves, the point where they meet, the flow you ask for and the rectangle flow x drop (its area is the hydraulic power); `doubled` adds the dashed rectangle at twice the flow, which is eight times as large, and may run off the top of the window on purpose. Fix `domain` when a slider moves the curves. Slide `120-pump`: a flow slider with live power, and a narrow-channel step. Tested: drop x4 for double flow, power x8, 20 L/min at 40 kPa and 45 % is 29.6 W, the operating point is on both curves, narrower channel gives lower operating flow. Limits: efficiency is constant, no laminar range, no fittings.

## Battery heat: HeatSplit, BiotCheck, RateCurve
Three pictures for a talk on battery heat, each with its formulas in a pure file (`heatSplit.ts`, `biot.ts`, `arrhenius.ts`) and hand-checked tests (`tests/unit/cycles-battery-heat.test.ts`). All values in the demo are invented samples; every slide says so. Text is at least 26 px; the three share the frame in `plotKit.tsx`.

**HeatSplit.** Heat in a cell = resistance part `I^2 R` + reaction part `-I T dU/dT`. Sign convention (in `heatSplit.ts`, in the plot, on the slide): current is positive on discharge and negative on charge; heat made is above the axis, heat taken in below it; the resistance part is always positive; the reaction part changes sign with the current (with dU/dT < 0 it makes heat on discharge and takes it in on charge). `heatSplit({ capacityAh, resistanceMOhm, dUdTmVK, tempC, cRate, direction })` gives `current`, `resistive`, `reaction`, `total`, `reactionShare` and `crossoverC` (= T |dU/dT| / (R capacity): below it the reaction part is the larger). Defaults: 60 Ah, 1 mOhm, -0.1 mV/K, 25 degC; so 1C discharge is 3.60 W + 1.79 W, 1C charge 3.60 W - 1.79 W, equal at 0.497 C. `<HeatSplit direction="charge" cRate={inputs.cRate} />` draws stacked areas against speed (0 to 3 C), the dashed sum, the marker; switch `direction` by step (slide `130-heat-split` uses a hidden model input set by its steps). Limits: no heat of mixing, R does not change with temperature or charge.

**BiotCheck.** A cell as a slab 2L thick with uniform heat generation and both faces cooled. L is the HALF thickness. Exact steady profile `T(x) = Tf + q L/h + q (L^2 - x^2)/(2k)`, `Bi = h L / k`, middle minus face `q L^2/(2k)`, ratio to the face-to-coolant drop `Bi/2`. `slab({ halfThicknessMm, k, h, qGen, fluidC })` returns `Bi`, `faceC`, `midC`, `midRise`, `faceRise`, `verdict` (`uniform` under 0.1, else `gradient`) and the profile. `<BiotCheck halfThicknessMm k h qGen fluidC cooling="air" />` draws the cell in section coloured by the profile, the profile with the coolant line, and the verdict in words. The temperature axis and colours are fitted to the profile unless you pass `scale`: read the axis. Slide `140-biot`: a slider for h and steps air (15) and liquid (250). Note the middle-to-face rise does not depend on h; h changes how big the drop at the surface is, and Bi compares the two. Limits: edges and heat flow along the plate, layered conductivity, time.

**RateCurve.** Arrhenius: `rate = exp(Ea/R (1/Tref - 1/T))`; life = life at the reference over the rate. `arrhenius({ eaKJ, refC, tempC, lifeAtRefYears })` gives `rate` and `lifeYears`; 50 kJ/mol gives 1.92 times at 35 degC, 3.55 times at 45 degC (10 years becomes 2.8). `<RateCurve eaKJ tempC />` draws the curve against 0 to 60 degC, the 25 degC line, the marker, and a hatched band below 10 degC that says cold has its own damage and is not in this curve (set `coldBelow` to change it). It is a model of ageing by heat for one mechanism; the slide says so. Slide `150-rate`: temperature slider, steps for the activation energy (50 and 80).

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
Tables are loaded with the rest of the library (about 0.5 MB source for five fluids). The four-way valve, piston and centrifugal compressors, fan, receiver, electric heater, radiator and cold plate are not drawn yet; Otto, Diesel and Brayton have maths and tests but no picture. Water tables now run to 280 K of subcooling (liquid below the table's lowest temperature is a linear continuation of the saturated line, so the numbers there are good to a few kJ/kg, not to the table). Gas dynamics is isentropic only; no shocks, friction or real-gas effects. Steam cycle and exchanger have no pressure drops.
