// Public API of the component track. Decks import everything from 'slidelab'.
import './components.css'

export { Slide, Panel, Stack, Columns, Grid, Spacer, Frame } from './layout.tsx'
export type { SlideProps, StackProps, ColumnsProps } from './layout.tsx'
export {
  Title, Subtitle, Kicker, Text, List, Callout, Quote, Stat, Compare, Icon, Timeline, Process, Agenda, SectionBreak, Closing,
} from './text.tsx'
export type { ListItem, StatProps, TimelineItem, ProcessStep, LucideLike } from './text.tsx'
export { Tex } from './Tex.tsx'
export type { TexProps, TermDef, TexLine } from './Tex.tsx'
export { SignalMaster, InstrumentMaster, PosterMaster } from './masters.tsx'
export { Table, PeopleTable } from './Table.tsx'
export type { Column, Row, Highlight, TableProps } from './Table.tsx'
export { Figure, Video } from './Figure.tsx'
export { Code } from './Code.tsx'
export type { CodeProps } from './Code.tsx'
export { LinkCard } from './LinkCard.tsx'
export { defineReferences } from './References.tsx'
export type { ReferencesOptions } from './References.tsx'
export type { Reference, RefStyle } from './refs.ts'
export { Plot, Line, Area, Bars, Points, Rule, Band, Note } from './chart/Plot.tsx'
export type { PlotProps, AxisProps, LineProps, AreaProps, BarsProps, PointsProps, RuleProps, BandProps, NoteProps } from './chart/Plot.tsx'
