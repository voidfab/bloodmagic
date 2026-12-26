import type {Format, SliderOptions} from "./controls.js";

export interface WindowOptions extends Pick<SliderOptions,"min" | "max" | "step" | "page" | "format"> {
  gap?: number;
  labels?: readonly [string, string];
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
  format: Format;
  configure(options?: WindowOptions): this;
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
