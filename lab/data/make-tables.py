# Makes the fluid property tables used by src/cycles. Offline: run it by hand, check the output in.
#
#   uv run --with CoolProp python lab/data/make-tables.py
#
# Source: CoolProp (open source, https://coolprop.org), with its own equations of state:
#   Water   IAPWS-95 (Wagner and Pruss, J. Phys. Chem. Ref. Data 31, 2002)
#   R134a   Tillner-Roth and Baehr, J. Phys. Chem. Ref. Data 23, 1994
#   R1234yf Lemmon and Akasaka, Int. J. Thermophys. 43, 2022 (the equation CoolProp 8.1 ships)
#   R290    Lemmon, Mclinden and Wagner, J. Chem. Eng. Data 54, 2009 (propane)
#   R744    Span and Wagner, J. Phys. Chem. Ref. Data 25, 1996 (carbon dioxide)
# Reference state: refrigerants IIR (h = 200 kJ/kg and s = 1 kJ/(kg K) for saturated liquid at 0 degC),
# water the IAPWS-95 default (u = s = 0 for saturated liquid at the triple point).
#
# Each fluid gets one TypeScript file in src/cycles/tables/. Layout (see src/cycles/tables/types.ts):
#   sat    : saturation line on a temperature grid (dense near the critical point)
#   vap    : superheated vapour on a grid of ln(p) by superheat dT = T - Tsat(p)
#   liq    : subcooled liquid on a grid of ln(p) by subcooling dT = T - Tsat(p) (negative)
# Tables follow the saturation line, so the dome edge is exact and interpolation never crosses it.
# Also writes a few hundred check points straight from CoolProp (checks.ts) for the unit tests.
import json, math, os, sys
import CoolProp
import CoolProp.CoolProp as CP

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'cycles', 'tables')
CHECKS_OUT = os.path.join(os.path.dirname(__file__), 'checks.generated.ts')
# id, CoolProp name, Tlo (lowest temperature in the table, K), vapour superheat span (K), liquid subcooling span (K)
FLUIDS = [
    ('water',   'Water',   273.2, 600.0, 280.0),
    ('r134a',   'R134a',   200.0, 140.0, 80.0),
    ('r1234yf', 'R1234yf', 200.0, 140.0, 80.0),
    ('r290',    'Propane', 180.0, 140.0, 80.0),
    ('r744',    'CO2',     230.0, 100.0, 60.0),
]
NP, NTV, NTL, NSAT = 72, 28, 20, 100
PTOP = 0.97  # fraction of the critical pressure where the single-phase tables stop
def sig(x, n=7):
    return float(f'{x:.{n}g}')

def make(fid, cp, tlo, span_v, span_l):
    if fid != 'water':
        CP.set_reference_state(cp, 'IIR')
    tc, pc, M = CP.PropsSI('Tcrit', cp), CP.PropsSI('pcrit', cp), CP.PropsSI('molar_mass', cp)
    tcut = tc - 0.005
    # saturation, dense near the critical point
    T = [tc - (tc - tlo) * (1 - i / (NSAT - 1)) ** 2 if i < NSAT - 1 else tcut for i in range(NSAT)]
    T[-1] = tcut
    def s(prop, t, q): return CP.PropsSI(prop, 'T', t, 'Q', q, cp)
    sat = dict(T=[sig(t, 8) for t in T],
               p=[sig(s('P', t, 0) / 1000, 8) for t in T],
               hf=[sig(s('H', t, 0) / 1000) for t in T], hg=[sig(s('H', t, 1) / 1000) for t in T],
               sf=[sig(s('S', t, 0) / 1000) for t in T], sg=[sig(s('S', t, 1) / 1000) for t in T],
               vf=[sig(1 / s('D', t, 0)) for t in T], vg=[sig(1 / s('D', t, 1)) for t in T])
    crit = dict(T=tc, p=pc / 1000, h=CP.PropsSI('H', 'T', tc, 'P', pc * 1.0000001, cp) / 1000, s=CP.PropsSI('S', 'T', tc, 'P', pc * 1.0000001, cp) / 1000,
                v=1 / CP.PropsSI('rhocrit', cp))
    plo = CP.PropsSI('P', 'T', tlo, 'Q', 0, cp)
    phi = pc * PTOP
    lnp = [math.log(plo) + (math.log(phi) - math.log(plo)) * i / (NP - 1) for i in range(NP)]
    P = [math.exp(x) for x in lnp]
    Tsat = [CP.PropsSI('T', 'P', p, 'Q', 0, cp) for p in P]
    dtv = [span_v * (i / (NTV - 1)) ** 1.5 for i in range(NTV)]       # finer near the dome, where cp changes fastest
    dtl = [-span_l * (i / (NTL - 1)) ** 1.5 for i in range(NTL)][::-1]  # ends at 0
    satL = lambda T: (CP.PropsSI('H', 'T', T, 'Q', 0, cp), CP.PropsSI('S', 'T', T, 'Q', 0, cp), CP.PropsSI('D', 'T', T, 'Q', 0, cp))
    L0, L2 = satL(tlo), satL(tlo + 2.0)
    vap = {k: [] for k in 'hsv'}
    liq = {k: [] for k in 'hsv'}
    for p, ts in zip(P, Tsat):
        for d, tab, ph in ((dtv, vap, 1), (dtl, liq, 0)):
            rh, rs, rv = [], [], []
            for dt in d:
                if dt == 0:
                    t = ts; q = ph
                    h = CP.PropsSI('H', 'P', p, 'Q', q, cp); sv = CP.PropsSI('S', 'P', p, 'Q', q, cp); rho = CP.PropsSI('D', 'P', p, 'Q', q, cp)
                elif ph == 1 or ts + dt >= tlo:
                    t = ts + dt
                    h = CP.PropsSI('H', 'P', p, 'T', t, cp); sv = CP.PropsSI('S', 'P', p, 'T', t, cp); rho = CP.PropsSI('D', 'P', p, 'T', t, cp)
                else:
                    # liquid colder than the table is meant to cover: continue the saturated-liquid line from the lowest temperature, so the grid
                    # stays smooth for interpolation (clamping instead would put a kink in the grid and spoil the interpolation next to it)
                    k = (ts + dt - tlo) / 2.0
                    h = L0[0] + (L2[0] - L0[0]) * k; sv = L0[1] + (L2[1] - L0[1]) * k; rho = 1 / (1 / L0[2] + (1 / L2[2] - 1 / L0[2]) * k)
                rh.append(sig(h / 1000)); rs.append(sig(sv / 1000)); rv.append(sig(1 / rho))
            tab['h'].append(rh); tab['s'].append(rs); tab['v'].append(rv)
    t = dict(id=fid, name=cp, tc=tc, pc=pc / 1000, M=M * 1000, tlo=tlo, ptop=phi / 1000, plo=plo / 1000, crit=crit, sat=sat,
             lnp=[sig(x, 8) for x in lnp], tsat=[sig(x, 8) for x in Tsat],
             dtv=[sig(x, 6) for x in dtv], dtl=[sig(x, 6) for x in dtl], vap=vap, liq=liq)
    return t

def checks(fid, cp, t, n=70):
    # Deterministic pseudo-random points (no seed state shared with anything else): a van der Corput style sequence.
    def r(i, base):
        f, x = 1.0, 0.0
        while i > 0:
            f /= base; x += f * (i % base); i //= base
        return x
    out = dict(pt=[], ps=[], sat=[])
    tlo, tc = t['tlo'], t['tc']
    for i in range(1, n + 1):
        Ts = tlo + 0.97 * (tc - tlo) * r(i, 2)
        out['sat'].append([sig(Ts, 8)] + [sig(CP.PropsSI(k, 'T', Ts, 'Q', q, cp) / 1000, 8) for k, q in (('P', 0), ('H', 0), ('H', 1), ('S', 0), ('S', 1))])
        # superheated: pressure between plo and ptop, superheat inside the table
        lp = math.log(t['plo'] * 1000) + (math.log(t['ptop'] * 1000) - math.log(t['plo'] * 1000)) * r(i, 3)
        p = math.exp(lp)
        ts = CP.PropsSI('T', 'P', p, 'Q', 0, cp)
        dtv = (0.001 + 0.95 * r(i, 5)) * t['dtv'][-1]
        dtl = -(0.001 + 0.95 * r(i, 7)) * min(-t['dtl'][0], ts - tlo - 0.5)
        for d in (dtv, dtl):
            T = ts + d
            if T < tlo: continue
            out['pt'].append([sig(p / 1000, 8), sig(T, 8)] + [sig(CP.PropsSI(k, 'P', p, 'T', T, cp) / 1000 * (1 if k != 'D' else 1000), 8) if k != 'D' else sig(1 / CP.PropsSI('D', 'P', p, 'T', T, cp), 8) for k in ('H', 'S', 'D')])
        # isentropic points: s of a vapour state, followed to another pressure
        s0 = CP.PropsSI('S', 'P', p, 'T', ts + dtv, cp)
        lp2 = lp + (math.log(t['ptop'] * 1000) - lp) * r(i, 11)
        p2 = math.exp(lp2)
        try:
            out['ps'].append([sig(p2 / 1000, 8), sig(s0 / 1000, 8), sig(CP.PropsSI('H', 'P', p2, 'S', s0, cp) / 1000, 8), sig(CP.PropsSI('T', 'P', p2, 'S', s0, cp), 8)])
        except Exception:
            pass
    return out

def ts_file(fid, t):
    body = json.dumps(t, separators=(',', ':'))
    return ('// GENERATED by lab/data/make-tables.py from CoolProp %s. Do not edit.\n'
            "import type { FluidTable } from './types.ts'\n"
            'export const %s: FluidTable = %s\n' % (CoolProp.__version__, fid.upper(), body))

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    allchecks = {}
    for fid, cp, tlo, sv, sl in FLUIDS:
        t = make(fid, cp, tlo, sv, sl)
        with open(os.path.join(OUT, fid + '.ts'), 'w') as f:
            f.write(ts_file(fid, t))
        allchecks[fid] = checks(fid, cp, t)
        print(fid, 'ok', os.path.getsize(os.path.join(OUT, fid + '.ts')) // 1024, 'kB')
    with open(CHECKS_OUT, 'w') as f:
        f.write('// GENERATED by lab/data/make-tables.py: values straight from CoolProp %s, for the unit tests. Do not edit.\n' % CoolProp.__version__)
        f.write('// sat: [T K, p kPa, hf, hg, sf, sg]  pt: [p kPa, T K, h kJ/kg, s kJ/kgK, v m3/kg]  ps: [p kPa, s kJ/kgK, h kJ/kg, T K]\n')
        f.write('export const CHECKS: Record<string, { sat: number[][]; pt: number[][]; ps: number[][] }> = ' + json.dumps(allchecks, separators=(',', ':')) + '\n')
    print('CoolProp', CoolProp.__version__)
