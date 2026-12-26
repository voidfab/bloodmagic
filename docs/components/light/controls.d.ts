/** Public DOM bindings. Load this module once before creating controls. */
export type Format = (value: number) => string;
export type Pair = readonly [number, number];
export interface Scale {
  min: number;
  max: number;
  step: number;
  value: number;
}
export interface SliderOptions extends Partial<Scale> {
  origin?: number;
  /** Number of ticks in a page. */
  page?: number;
  label?: string;
  format?: Format;
}
export interface Signal {
  rms: number;
  balance: number;
  phase: number;
  edge: number;
  gain: number;
  amount: number;
}
export interface DialFace {
  cursor: number;
  origin: number;
  aperture: number;
}
export interface Relief {
  times: number;
  bins: number;
  top: number;
  floor: number;
  ceiling: number;
  depth: number;
  skew: number;
  values: ArrayLike<number>;
}
export interface Grid {
  cols: number;
  rows: number;
  samples: number;
}
export interface LightFrame {
  controls: Float32Array;
  grid: Float32Array;
}
/** Shared WASM instance. Copy frame and note views before calling it again. */
export interface LightEngine {
  readonly module: WebAssembly.Module;
  readonly source: string;
  adjust(scale: Scale, kind: 0 | 1 | 2 | 3 | 4, amount: number): number;
  /** Owned interleaved min, max pairs. */
  envelope(samples: ArrayLike<number>, bins: number): Float32Array;
  strike(time: number, index: number, pan: number): Float32Array;
  scene(seconds: number, width: number, height: number, samples: number, cols: number,
    rows: number, signal?: Signal): LightFrame;
  dial(face: DialFace, width: number, samples: number, cols: number, rows: number): LightFrame;
  relief(spec: Relief, width: number, height: number, samples: number, cols: number, rows: number): LightFrame;
}
export function loadControls(): Promise<LightEngine>;
export function validScale(min: number, max: number, step: number): boolean;
export function keyboardValue(engine: LightEngine, scale: Scale & {origin: number, pageSize: number, stops?: SampleScale | null},
  event: Pick<KeyboardEvent,"key" | "shiftKey">): number | undefined;
export function drawLight(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number,
  view: {dial: DialFace} | {relief: Relief}, spec: Grid): boolean;
export function drawDial(ctx: CanvasRenderingContext2D, width: number, height: number, px: number,
  face: Partial<DialFace> & {cursor: number, ink?: string, hot?: string, quiet?: boolean}): "light" | "vector";

/** Programmatic assignments are silent. Listen to input and change for user edits. */
export abstract class PhysicalSlider extends HTMLElement implements Scale {
  readonly disabled: boolean;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly origin: number;
  readonly pageSize: number;
  readonly fraction: number;
  value: number;
  format: Format;
  disabledText?: string;
  configure(options: SliderOptions): this;
  increment(ticks?: number): void;
  reset(): void;
  seekFraction(fraction: number): void;
  invalidate(): void;
}
/** A copied, strictly increasing set of finite readings. */
export class SampleScale {
  constructor(values: ArrayLike<number>);
  readonly min: number;
  readonly max: number;
  readonly gap: number;
  readonly length: number;
  /** Index into the original stops. Out-of-range indices return undefined. */
  valueAt(index: number): number | undefined;
  /** Index of the nearest stop. Ties resolve to the earlier stop. */
  index(value: number): number;
  nearest(value: number): number;
  fraction(value: number): number;
  /** Nearest physical value at a normalized position on the whole axis. */
  at(fraction: number): number;
  /** Advance by whole records and clamp at either end. */
  moveBy(value: number, ticks: number): number;
}
/** Bounds and reset value must be stops. They constrain editing without rescaling the face. */
export interface SampleDialOptions extends Omit<SliderOptions,"step"> {
  stops: ArrayLike<number> | SampleScale;
  step?: never;
}
export class LightDial extends PhysicalSlider {
  configure(options: SliderOptions | SampleDialOptions): this;
  readonly stops?: SampleScale | null;
  /** White reference mark in physical units. Defaults to the reset value. */
  reference?: number;
  unit?: string;
  reading?: Format;
  /** Independent normalized optical opening. Defaults to the cursor fraction. */
  aperture?: number;
}
export class SignalStrip extends PhysicalSlider {
  samples?: ArrayLike<number>;
  domain?: Pair | null;
  selection?: Pair | null;
  markers?: readonly number[];
}
export class EventRail extends PhysicalSlider {
  weights?: ArrayLike<number>;
}
declare global {
  interface HTMLElementTagNameMap {
    "bm-light-dial": LightDial;
    "bm-signal-strip": SignalStrip;
    "bm-event-rail": EventRail;
  }
}
