export type Point = { x: number; y: number };
export type AssetKind = 'sprite' | 'character' | 'tileset' | 'effect';
export type Layer = { id: string; name: string; visible: boolean; locked: boolean; pixels: number[]; mask?:number[] };
export type Frame = { id: string; duration: number; direction: string; locked: boolean; layers: Layer[]; tileMask?: number };
export type Identity = {
  id: string; description: string; palette: string[]; proportions: string;
  features: string[]; lighting: string; approved: boolean;
};
export type Asset = {
  id: string; name: string; kind: AssetKind; width: number; height: number;
  frames: Frame[]; identity: Identity; style: string; perspective: string;
  tags: string[]; tileSize?: number; revisions: { date: string; label: string }[];
  lockedRegions?: {x:number;y:number;w:number;h:number}[];
};
export type Project = {
  version: 1; id: string; name: string; updated: string; assets: Asset[];
  palette: string[]; rules: { lighting: string; strictPalette: boolean; style: string };
  conversations?: { date:string; prompt:string; operation:'create'|'animate'|'edit'; assetId:string; notes:string[]; usage?:{input:number;output:number;cost?:number} }[];
};
export const uid = () => globalThis.crypto.randomUUID();
export const DEFAULT_PALETTE = [
  '#211c30','#302640','#453553','#60465f','#80576a','#a46d74',
  '#38445c','#4f6077','#70859a','#a2b3bf','#d7d9d2','#f4e5c4',
  '#56382d','#885335','#b87b42','#e6ac58','#ffe08b','#f4f2dc',
  '#284b49','#397460','#61a272','#a3c77a','#63384b','#b95755',
];
export const PALETTES: Record<string, string[]> = {
  'Atelier dusk': DEFAULT_PALETTE,
  'Game Boy': ['#0f380f','#306230','#8bac0f','#9bbc0f'],
  'Warm earth': ['#28202e','#52333b','#825044','#b9764e','#e6a76c','#f7d9a1','#fff1ce'],
  'Ocean': ['#18243b','#263e5c','#305c78','#39839a','#65b6b5','#a9ddd0','#e1f3df'],
};
export function colorNumber(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return 0;
  return ((parseInt(hex.slice(1), 16) << 8) | 255) >>> 0;
}
export function colorHex(value: number): string {
  return value === 0 ? 'transparent' : '#' + (value >>> 8).toString(16).padStart(6, '0');
}
export function makeLayer(width: number, height: number, name = 'Artwork'): Layer {
  return { id: uid(), name, visible: true, locked: false, pixels: Array(width * height).fill(0) };
}
export function makeFrame(width: number, height: number): Frame {
  return { id: uid(), duration: 125, direction: 'South', locked: false, layers: [makeLayer(width, height)] };
}
export function cloneFrame(frame: Frame): Frame {
  const copy = structuredClone(frame);
  copy.id = uid(); copy.locked = false;
  copy.layers.forEach(layer => { layer.id = uid(); });
  return copy;
}
export function composite(frame: Frame, size: number): number[] {
  const result = Array(size).fill(0) as number[];
  for (const layer of frame.layers) {
    if (!layer.visible) continue;
    for (let i = 0; i < size; i++) if (layer.pixels[i] && (!layer.mask || layer.mask[i])) result[i] = layer.pixels[i];
  }
  return result;
}
export function pixelBytes(pixels: number[]): Uint8ClampedArray<ArrayBuffer> {
  const bytes = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach((v, i) => { bytes[i*4] = v >>> 24; bytes[i*4+1] = (v >>> 16) & 255; bytes[i*4+2] = (v >>> 8) & 255; bytes[i*4+3] = v & 255; });
  return bytes;
}
