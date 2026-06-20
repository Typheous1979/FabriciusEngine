// Calibration metrics (M2 increment 7). PURE confusion-matrix math over labeled predictions. The
// positive class is "the design is GOOD/acceptable":
//   - good + pass = TP (correctly accepted)   - good + fail = FN (wrongly rejected)
//   - bad  + fail = TN (correctly rejected)    - bad  + pass = FP (wrongly accepted — the dangerous one)
// The negative-control-failure-rate (= TN/(TN+FP), specificity) is the oracle-integrity figure: the
// fraction of deliberately-broken designs the harness correctly FAILS (consulting-log rule 4).

export type CalibrationLabel = 'good' | 'bad';
export type Prediction = 'pass' | 'fail';

export interface LabeledPrediction {
  id: string;
  label: CalibrationLabel;
  predicted: Prediction;
}

export interface ConfusionMatrix {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export interface CalibrationMetrics {
  n: number;
  confusion: ConfusionMatrix;
  precision: number | null; // TP/(TP+FP); null if nothing was predicted pass
  recall: number | null; // TP/(TP+FN); null if there are no good items
  negativeControlFailureRate: number | null; // TN/(TN+FP); null if there are no bad items
  accuracy: number | null; // (TP+TN)/N; null if empty
}

function ratio(num: number, denom: number): number | null {
  return denom > 0 ? num / denom : null;
}

export function computeMetrics(predictions: readonly LabeledPrediction[]): CalibrationMetrics {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (const p of predictions) {
    const good = p.label === 'good';
    const pass = p.predicted === 'pass';
    if (good && pass) tp += 1;
    else if (good && !pass) fn += 1;
    else if (!good && !pass) tn += 1;
    else fp += 1;
  }
  return {
    n: predictions.length,
    confusion: { tp, fp, tn, fn },
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    negativeControlFailureRate: ratio(tn, tn + fp),
    accuracy: predictions.length > 0 ? (tp + tn) / predictions.length : null,
  };
}
