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

/**
 * Полифоническое распознавание аккордов (нескольких нот одновременно)
 * по спектру FFT с подавлением гармоник нижних нот.
 */
export function detectChordPolyphonic(
  freqDb: Float32Array,
  sampleRate: number,
  fftSize: number,
  noiseThresholdRms = 0.015,
  rms = 0.05,
  maxNotes = 4
): number[] {
  if (rms < noiseThresholdRms) return [];

  const binHz = sampleRate / fftSize;
  const minDb = -72 + Math.min(25, noiseThresholdRms * 500);

  // Оценка амплитуды для каждой клавиши от C2 (36) до C7 (96)
  const noteEnergies = new Float32Array(128);
  noteEnergies.fill(-120);

  for (let midi = 36; midi <= 96; midi++) {
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const exactBin = freq / binHz;
    const bin = Math.round(exactBin);
    if (bin <= 1 || bin >= freqDb.length - 1) continue;

    // Берём максимум в узкой окрестности бина (±1 бин для низких частот)
    const peakDb = Math.max(freqDb[bin - 1], freqDb[bin], freqDb[bin + 1]);
    noteEnergies[midi] = peakDb;
  }

  // Находим глобальный максимум, чтобы отсекать слишком тихие паразитные пики
  let globalMaxDb = -120;
  for (let midi = 36; midi <= 96; midi++) {
    if (noteEnergies[midi] > globalMaxDb) {
      globalMaxDb = noteEnergies[midi];
    }
  }
  if (globalMaxDb < minDb) return [];

  const relativeFloorDb = Math.max(minDb, globalMaxDb - 18);
  const selected: number[] = [];
  const suppressed = new Float32Array(noteEnergies);

  // Итеративно выбираем локальные максимумы (начиная с самого громкого) и подавляем их гармоники
  for (let iter = 0; iter < maxNotes; iter++) {
    let bestMidi = -1;
    let bestDb = relativeFloorDb;

    for (let midi = 36; midi <= 96; midi++) {
      const val = suppressed[midi];
      if (val > bestDb && val >= suppressed[midi - 1] && val >= suppressed[midi + 1]) {
        bestDb = val;
        bestMidi = midi;
      }
    }

    if (bestMidi === -1) break;

    // Проверяем, не является ли кандидат чистой 2-й или 3-й гармоникой уже найденной более низкой ноты
    let isPureOvertone = false;
    for (const lower of selected) {
      if (bestMidi - lower === 12 || bestMidi - lower === 19 || bestMidi - lower === 24) {
        if (bestDb < noteEnergies[lower] - 5) {
          isPureOvertone = true;
          break;
        }
      }
    }

    if (isPureOvertone) {
      suppressed[bestMidi] = -120;
      continue;
    }

    selected.push(bestMidi);
    suppressed[bestMidi] = -120;
    if (bestMidi > 36) suppressed[bestMidi - 1] = -120;
    if (bestMidi < 96) suppressed[bestMidi + 1] = -120;

    // Ослабляем гармоники выбранной ноты (октава +12, квинта через октаву +19, две октавы +24)
    const harmonicOffsets = [12, 19, 24, 28, 31];
    const penalties = [12, 10, 8, 6, 5];
    for (let h = 0; h < harmonicOffsets.length; h++) {
      const target = bestMidi + harmonicOffsets[h];
      if (target <= 96) {
        suppressed[target] -= penalties[h];
      }
    }
  }

  return selected.sort((a, b) => a - b);
}
