declare module "sherpa-onnx-node" {
  type Audio = { samples: Float32Array; sampleRate: number };
  class OfflineTts {
    constructor(config: unknown);
    generate(o: { text: string; sid: number; speed: number }): Audio;
  }
  const sherpa: { OfflineTts: typeof OfflineTts; writeWave(arquivo: string, a: Audio): void };
  export default sherpa;
}
