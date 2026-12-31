export type ForecastMethod = 'naive' | 'mean' | 'drift'
export interface TimeSeriesPoint {
  x: number
  y: number
}
export interface ForecastScore {
  method: ForecastMethod
  mae: number
  rmse: number
  forecast: number[]
}
export interface TimeSeriesAnalysis {
  interval: number
  trend: { intercept: number; slope: number }
  detrended: number[]
  acf: number[]
  confidence: number
  validation: { trainCount: number; testCount: number; scores: ForecastScore[] }
  forecasts: Record<ForecastMethod, number[]>
}

const METHODS: ForecastMethod[] = ['naive', 'mean', 'drift']

function finiteSeries(points: TimeSeriesPoint[]) {
  if (points.length < 8) throw new Error('Enter at least 8 finite observations to analyze a time series.')
  if (points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y)))
    throw new Error('Time and value entries must all be finite numbers.')
  for (let i = 1; i < points.length; i++)
    if (!(points[i].x > points[i - 1].x)) throw new Error('Time values must be strictly increasing.')
  const interval = points[1].x - points[0].x
  if (!Number.isFinite(interval) || interval <= 0)
    throw new Error('Time values must have a positive finite interval.')
  for (let i = 2; i < points.length; i++) {
    const step = points[i].x - points[i - 1].x
    if (Math.abs(step - interval) > Math.max(Math.abs(interval), Math.abs(step), 1) * 1e-7)
      throw new Error('Time values must be evenly spaced. Resample irregular observations first.')
  }
  return interval
}

function detrend(values: number[]) {
  const centerX = (values.length - 1) / 2
  const centerY = values.reduce((sum, value) => sum + value, 0) / values.length
  const denominator = values.reduce((sum, _, index) => sum + (index - centerX) ** 2, 0)
  const slope =
    values.reduce((sum, value, index) => sum + (index - centerX) * (value - centerY), 0) / denominator
  const intercept = centerY - slope * centerX
  return { intercept, slope, residuals: values.map((value, index) => value - (intercept + slope * index)) }
}

function baseline(residuals: number[], horizon: number, method: ForecastMethod) {
  const last = residuals.at(-1)!
  if (method === 'naive') return Array.from({ length: horizon }, () => last)
  if (method === 'mean') {
    const mean = residuals.reduce((sum, value) => sum + value, 0) / residuals.length
    return Array.from({ length: horizon }, () => mean)
  }
  const slope = residuals.length > 1 ? (last - residuals[0]) / (residuals.length - 1) : 0
  return Array.from({ length: horizon }, (_, index) => last + slope * (index + 1))
}

function forecast(values: number[], horizon: number, method: ForecastMethod) {
  const trend = detrend(values)
  return baseline(trend.residuals, horizon, method).map(
    (residual, index) => trend.intercept + trend.slope * (values.length + index) + residual,
  )
}

export function analyzeTimeSeries(
  points: TimeSeriesPoint[],
  horizon: number,
  validationFraction = 0.25,
): TimeSeriesAnalysis {
  const interval = finiteSeries(points)
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 100)
    throw new Error('Forecast horizon must be a whole number from 1 to 100.')
  if (!Number.isFinite(validationFraction) || validationFraction < 0.15 || validationFraction > 0.4)
    throw new Error('Validation share must be between 15% and 40%.')
  const values = points.map((point) => point.y)
  const testCount = Math.max(2, Math.round(values.length * validationFraction))
  const trainCount = values.length - testCount
  if (trainCount < 6)
    throw new Error('Validation needs at least 6 training observations and 2 test observations.')
  const train = values.slice(0, trainCount),
    test = values.slice(trainCount)
  const trainTrend = detrend(train),
    fullTrend = detrend(values)
  const maxLag = Math.min(20, Math.floor(values.length / 2))
  const residualMean = fullTrend.residuals.reduce((sum, value) => sum + value, 0) / values.length
  const centered = fullTrend.residuals.map((value) => value - residualMean)
  const variance = centered.reduce((sum, value) => sum + value * value, 0)
  const acf = Array.from({ length: maxLag + 1 }, (_, lag) =>
    lag === 0
      ? 1
      : centered.slice(lag).reduce((sum, value, index) => sum + value * centered[index], 0) / variance,
  )
  if (acf.some((value) => !Number.isFinite(value)))
    throw new Error('Autocorrelation is undefined for constant detrended values.')
  const scores = METHODS.map((method) => {
    const residualForecast = baseline(trainTrend.residuals, testCount, method)
    const predictions = residualForecast.map(
      (residual, index) => trainTrend.intercept + trainTrend.slope * (train.length + index) + residual,
    )
    const errors = test.map((value, index) => value - predictions[index])
    return {
      method,
      mae: errors.reduce((sum, error) => sum + Math.abs(error), 0) / errors.length,
      rmse: Math.sqrt(errors.reduce((sum, error) => sum + error * error, 0) / errors.length),
      forecast: predictions,
    }
  })
  const forecasts = Object.fromEntries(
    METHODS.map((method) => [method, forecast(values, horizon, method)]),
  ) as Record<ForecastMethod, number[]>
  if (
    ![
      ...acf,
      ...scores.flatMap((score) => [score.mae, score.rmse, ...score.forecast]),
      ...Object.values(forecasts).flat(),
    ].every(Number.isFinite)
  )
    throw new Error('Analysis produced a non-finite value; check the scale of your observations.')
  return {
    interval,
    trend: { intercept: fullTrend.intercept, slope: fullTrend.slope },
    detrended: fullTrend.residuals,
    acf,
    confidence: 1.96 / Math.sqrt(values.length),
    validation: { trainCount, testCount, scores },
    forecasts,
  }
}
