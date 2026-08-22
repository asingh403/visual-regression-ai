declare module 'resemblejs' {
  export interface ResembleResult {
    rawMisMatchPercentage: number;
    misMatchPercentage: string;
    isSameDimensions: boolean;
    dimensionDifference: { width: number; height: number };
    diffBounds: { top: number; left: number; bottom: number; right: number };
    getBuffer(includeOriginal?: boolean): Buffer;
  }

  interface ResembleApi {
    (image: Buffer): unknown;
    compare(
      baseline: Buffer,
      current: Buffer,
      options: Record<string, unknown>,
      callback: (error: Error | null, result: ResembleResult) => void,
    ): void;
  }

  const resemble: ResembleApi;
  export default resemble;
}
