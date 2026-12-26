import type {Grid, Signal} from "./controls.js";

type Vector = [number, number, number, number];
export interface LightView {
  yaw: number;
  pitch: number;
  focus: number;
  zoom: number;
  light: number;
  flow: number;
  color: "Auto" | "Copper" | "Ice" | "Silver" | "Cinder";
  touch: Vector;
  wave: Vector;
  signal?: Signal;
}
export interface Quality extends Partial<Grid> {
  width?: number;
  height?: number;
}
export function defaults(): LightView;
export class LightField extends HTMLElement {
  readonly canvas: HTMLCanvasElement;
  readonly backend?: "WebGL 2" | "Contours";
  prepare(): Promise<this>;
  /** Render one frame. The caller owns time and scheduling. */
  draw(seconds: number, options?: Partial<LightView>, quality?: Quality): HTMLCanvasElement;
}
declare global {
  interface HTMLElementTagNameMap {
    "bm-light-field": LightField;
  }
}
