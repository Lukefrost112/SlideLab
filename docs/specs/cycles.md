# Track G: thermodynamic cycles

Components to draw, explain and compute energy systems. Owns `src/cycles/`, `decks/demo-cycles/`, `docs/cycles.md`, `lab/data/` (the script that makes the property tables).
General: refrigeration, heat pumps, power cycles, cooling loops. Sample numbers come from property data or are marked as placeholders.

## Machines (drawn, one visual family, SVG from theme tokens, crisp from 80 px to 900 px)
`Compressor` (scroll, piston, centrifugal), `Turbine`, `Nozzle`, `Diffuser`, `Evaporator`, `Condenser`, `HeatExchanger` (plate, shell and tube, counterflow), `ExpansionValve`, `FourWayValve`, `Pump`, `Fan`, `Boiler`, `Receiver`, `ElectricHeater`, `Radiator`, `ColdPlate`.
Two looks of the same machine: `symbol` (the engineering schematic sign) and `cutaway` (what is inside, moving: rotor turns, piston moves, liquid boils into bubbles, vapour condenses into drops, flow speeds up in the throat).
Motion shows the physics and comes from the clock: speed and amount are props that take step values. A settled still reads on paper. Ports have names and positions.

## `Cycle` circuit: `Loop`
Machines placed by name on a grid, pipes routed between ports, the fluid runs through them coloured by temperature or phase (liquid, mix, vapour), arrows for heat and work with values, state points numbered. A step focuses one machine: it grows from symbol to cutaway while the rest steps back.
Reversible (heat pump heating or cooling) by one step value.

## Property data
Saturation line and superheated or subcooled points for a few fluids: water, R134a, R1234yf, R290 (propane), R744 (CO2). Made by a script with CoolProp (open source, cite it in the file and docs, with version and equation of state), stored as small tables, interpolated; unit tests compare with published reference points and say which.
`PropertyPlot`: p-h, T-s and p-v with the dome, quality lines, isotherms on request, log pressure axis.
`refrigeration({ fluid, evaporating, condensing, superheat, subcooling, efficiency, massFlow })`: the four states, heat, work, COP, checked (first law closes, COP below Carnot).
`Loop` and `PropertyPlot` share states: one step marks the same state on both, a marker travels round both at once. Works with the live sliders of `src/live` (outdoor temperature changes the cycle and the COP).

## Order
1. Data and `refrigeration` with tests. 2. Compressor, Condenser, ExpansionValve, Evaporator, `Loop`. 3. `PropertyPlot`, linked. 4. Heat pump slide with slider: outdoor temperature, COP against an electric heater. 5. The other machines. 6. Nozzle with speed, pressure and temperature along its length (ideal gas, isentropic, formulas tested).
