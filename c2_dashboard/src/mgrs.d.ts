declare module 'mgrs' {
  export function forward(ll: [number, number]): string;
  export function inverse(mgrs: string): [number, number];
  export function toPoint(mgrs: string): [number, number];
}
