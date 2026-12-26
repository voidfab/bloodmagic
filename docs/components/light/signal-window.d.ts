import type {Format, SampleScale, SliderOptions} from "./controls.js";

export interface WindowOptions extends Pick<SliderOptions,"min" | "max" | "step" | "page" | "format"> {
  gap?: number;
  stops?: never;
  labels?: readonly [string, string];
}
export interface StopOptions extends Pick<WindowOptions,"page" | "labels" | "format"> {
  /** Strictly increasing. Positions follow physical distance and keys follow records. */
  stops: ArrayLike<number> | SampleScale;
  gap?: never;
  step?: never;
  min?: never;
  max?: never;
}
export interface RangeEdit {
  start: number;
  end: number;
  side: "start" | "end";
}
export class SignalWindow extends HTMLElement {
  readonly start: number;
  readonly end: number;
  readonly gap: number;
  readonly stops?: SampleScale | null;
  format: Format;
  configure(options?: WindowOptions | StopOptions): this;
  /** Silent. Both endpoints use the configured scale's physical units. */
  setRange(start: number, end: number): void;
}
declare global {
  interface HTMLElementTagNameMap {
    "bm-signal-window": SignalWindow;
  }
  interface HTMLElementEventMap {
    rangeinput: CustomEvent<RangeEdit>;
    rangechange: CustomEvent<RangeEdit>;
  }
}
