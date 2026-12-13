// heic-decode ships no types. Only the lazy API used by the upload service (#651).
declare module "heic-decode" {
  type Dimensions = { width: number; height: number };
  type Frame = Dimensions & {
    decode(): Promise<Dimensions & { data: Uint8ClampedArray }>;
  };
  const decode: {
    all(options: { buffer: Uint8Array }): Promise<Frame[] & { dispose(): void }>;
  };
  export default decode;
}
