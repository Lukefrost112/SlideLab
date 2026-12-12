import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useStep } from '../core/steps.ts'
import { useStepIds } from '../components/util.ts'
import { stepInputs } from './model.ts'
import type { InputDef, LiveModel, OutputValue, Values } from './model.ts'
import { ModelStore, activeStore } from './store.ts'
import type { Snapshot } from './store.ts'

type AnyStore = ModelStore
const Stores = createContext<ReadonlyMap<string, AnyStore> | null>(null)
const Innermost = createContext<AnyStore | null>(null)

export interface ModelProps<I extends Record<string, InputDef>, O extends Record<string, OutputValue>> {
  of: LiveModel<I, O>
  /**
   * What each step shows: `{ slow: { current: 100 }, fast: { current: 200 } }`. An input a step does not name keeps the value
   * of the step before it (the model's own value before the first). Dragging changes inputs until the next step, which moves them to its values.
   */
  steps?: Record<string, Partial<Values<I>>>
  /** Seconds a step change takes to move the inputs. Default 0.6. */
  duration?: number
  children?: ReactNode
}

/** Holds the inputs of one model for the slide. Everything that follows from them is read inside it with `useModel`, `Slider`, `Readout`. */
export function Model<I extends Record<string, InputDef>, O extends Record<string, OutputValue>>(props: ModelProps<I, O>) {
  const { of: model } = props
  const step = useStep()
  const ids = useStepIds()
  const at = stepInputs(model as LiveModel<I, Record<string, OutputValue>>, props.steps, ids, step.index)
  const key = `${step.index}:${JSON.stringify(model.inputNames.map((n) => at[n]))}`
  const [store] = useState(() => new ModelStore<I, O>(model, at, key))
  // What each step shows, by id: a plain function of the props, so assigning it while rendering is safe and the same every time.
  store.named = Object.fromEntries(ids.map((id, i) => [id, stepInputs(model as LiveModel<I, Record<string, OutputValue>>, props.steps, ids, i)]))
  // A step change (or an edit of the step's values) sends the inputs to the step's values, even when they equal the previous step's: that is what undoes a drag.
  useEffect(() => {
    if (store.stepKey !== key) store.goTo(key, at, { duration: props.duration })
  })
  useLayoutEffect(() => store.attach(), [store])
  const parent = useContext(Stores)
  const stores = useMemo(() => new Map(parent ?? []).set(model.id, store as unknown as AnyStore), [parent, model.id, store])
  return (
    <Stores.Provider value={stores}>
      <Innermost.Provider value={store as unknown as AnyStore}>{props.children}</Innermost.Provider>
    </Stores.Provider>
  )
}

/** The store of the nearest <Model of={model}>. Outside React's reach (a 3D scene) it falls back to the model of that name on show. */
export function useModelStore<I extends Record<string, InputDef>, O extends Record<string, OutputValue>>(model: LiveModel<I, O>): ModelStore<I, O> {
  const ctx = useContext(Stores)
  const s = ctx?.get(model.id) ?? activeStore(model.id)
  if (!s) throw new Error(`This must be inside <Model of={...}> for the model "${model.id}"`)
  return s as unknown as ModelStore<I, O>
}

/** For components that take an optional `of`: that model's store, or the innermost <Model> around the component. */
export function useStoreFor(of: LiveModel<never, never> | LiveModel | undefined, who: string): AnyStore {
  const ctx = useContext(Stores)
  const inner = useContext(Innermost)
  const s = of ? (ctx?.get(of.id) ?? activeStore(of.id)) : inner
  if (!s) throw new Error(`<${who}> must be inside <Model of={...}>${of ? ` for the model "${of.id}"` : ''}`)
  return s
}

/**
 * The inputs and everything that follows from them, typed from the model. The component re-renders when any input moves.
 * Read one value only? Use `<Slider>` or `<Readout>`, which re-render when their own value changes.
 */
export function useModel<I extends Record<string, InputDef>, O extends Record<string, OutputValue>>(model: LiveModel<I, O>): Snapshot<I, O> {
  const store = useModelStore(model)
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}

/** `useModel` for a place where a hook is awkward: `<Live of={pack}>{({ inputs, outputs }) => ...}</Live>`. */
export function Live<I extends Record<string, InputDef>, O extends Record<string, OutputValue>>(props: { of: LiveModel<I, O>; children: (m: Snapshot<I, O>) => ReactNode }) {
  return <>{props.children(useModel(props.of))}</>
}
