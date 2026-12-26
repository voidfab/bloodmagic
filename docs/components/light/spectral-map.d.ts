import {PhysicalSlider, type Format, type Pair} from "./controls.js";

export interface SpectralData {
  /** Nonnegative linear amplitudes in time-major order. */
  spectrum: ArrayLike<number>;
  columns: number;
  bins?: number;
  nyquist?: number;
  duration: number;
  format?: Format;
  axisFormat?: Format;
}
export interface SpectralView {
  projection?: "relief" | "map";
  floor?: number;
  limit?: number;
}
export interface SpectralSample {
  column: number;
  bin: number;
  hz: number;
  value: number;
  db: number;
}
export class SpectralMap extends PhysicalSlider {
  selection?: Pair | null;
  readonly readout?: string;
  setData(data: SpectralData): void;
  show(options: SpectralView): void;
  sample(time: number, frequency: number): SpectralSample | undefined;
}
declare global {
  interface HTMLElementTagNameMap {
    "bm-spectral-map": SpectralMap;
  }
}
