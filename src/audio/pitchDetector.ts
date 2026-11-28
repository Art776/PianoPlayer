export interface PitchResult {
  frequency: number;
  midi: number;
  confidence: number;
  rms: number;
}

export function frequencyToMidi(frequency: number): number {
  return Math.round(69 + 12 * Math.log2(frequency / 440));
}

/**
 * Определение основной частоты ноты методом YIN (устойчив к гармоникам пианино).
 */
export function detectPitchYin(
  buffer: Float32Array,
  sampleRate: number,
  noiseThreshold = 0.015
): PitchResult | null {
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms < noiseThreshold) {
    return null;
  }

  const halfSize = Math.floor(buffer.length / 2);
  const minPeriod = Math.max(2, Math.floor(sampleRate / 4200)); // ~C8
  const maxPeriod = Math.min(halfSize - 1, Math.floor(sampleRate / 55)); // ~A1

  if (maxPeriod <= minPeriod) return null;

  const yinBuffer = new Float32Array(maxPeriod + 1);

  // 1. Разностная функция
  for (let tau = minPeriod; tau <= maxPeriod; tau++) {
    let diff = 0;
    for (let i = 0; i < halfSize; i++) {
      const delta = buffer[i] - buffer[i + tau];
      diff += delta * delta;
    }
    yinBuffer[tau] = diff;
  }

  // 2. Кумулятивная нормированная разностная функция (CMNDF)
  yinBuffer[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxPeriod; tau++) {
    runningSum += yinBuffer[tau];
    yinBuffer[tau] = runningSum > 0 ? (yinBuffer[tau] * tau) / runningSum : 1;
  }

  // 3. Поиск первого локального минимума ниже порога
  const yinThreshold = 0.16;
  let tauEstimate = -1;

  for (let tau = minPeriod; tau < maxPeriod; tau++) {
    if (yinBuffer[tau] < yinThreshold) {
      while (tau + 1 <= maxPeriod && yinBuffer[tau + 1] < yinBuffer[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  if (tauEstimate === -1) return null;

  // 4. Параболическая интерполяция для точной частоты
  let betterTau = tauEstimate;
  if (tauEstimate > minPeriod && tauEstimate < maxPeriod) {
    const s0 = yinBuffer[tauEstimate - 1];
    const s1 = yinBuffer[tauEstimate];
    const s2 = yinBuffer[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-9) {
      betterTau = tauEstimate + (s2 - s0) / denom;
    }
  }

  const frequency = sampleRate / betterTau;
  if (!Number.isFinite(frequency) || frequency < 50 || frequency > 4200) {
    return null;
  }

  const midi = frequencyToMidi(frequency);
  const confidence = Math.max(0, Math.min(1, 1 - yinBuffer[tauEstimate]));

  return { frequency, midi, confidence, rms };
}
