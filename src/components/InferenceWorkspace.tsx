import { useMemo, useState } from 'react'
import {
  bayesianSummary,
  meanInterval,
  meanTest,
  proportionInterval,
  proportionTest,
  simulateMeans,
  simulatePosterior,
  type Alternative,
  type BayesianSummary,
  type Population,
} from '../lib/inference'
import { Modal } from './Modal'

type Tab = 'interval' | 'test' | 'simulation' | 'bayesian'
const fmt = (value: number, digits = 4) =>
  Number.isFinite(value) ? Number(value.toPrecision(digits)).toString() : '—'
const alternatives: { value: Alternative; label: string }[] = [
  { value: 'two-sided', label: 'Two-sided (≠)' },
  { value: 'less', label: 'Less than (<)' },
  { value: 'greater', label: 'Greater than (>)' },
]

function Assumptions({ children }: { children: string[] }) {
  return (
    <section className="inference-assumptions" aria-label="Assumptions">
      <h3>Assumptions</h3>
      <ul>
        {children.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  )
}

function SamplingPlot({ means }: { means: number[] }) {
  const bins = 28,
    min = Math.min(...means),
    max = Math.max(...means),
    width = max - min || 1
  const counts = Array.from({ length: bins }, () => 0)
  means.forEach((value) => counts[Math.min(bins - 1, Math.floor(((value - min) / width) * bins))]++)
  const peak = Math.max(...counts)
  return (
    <svg
      className="inference-histogram"
      viewBox="0 0 640 210"
      role="img"
      aria-label={`Histogram of ${means.length} simulated sample means`}
    >
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1="40" x2="625" y1={20 + f * 150} y2={20 + f * 150} className="approx-grid" />
          <text x="32" y={24 + f * 150} textAnchor="end">
            {fmt(peak * (1 - f), 2)}
          </text>
        </g>
      ))}
      {counts.map((count, index) => (
        <rect
          key={index}
          x={41 + index * 20.7}
          y={170 - (count / peak) * 146}
          width="18.5"
          height={(count / peak) * 146}
          rx="2"
          fill="#6254db"
          opacity=".82"
        />
      ))}
      <line x1="40" x2="625" y1="170" y2="170" className="approx-axis" />
      <text x="40" y="196">
        {fmt(min, 3)}
      </text>
      <text x="625" y="196" textAnchor="end">
        Sample mean · {fmt(max, 3)}
      </text>
    </svg>
  )
}

function BayesianPlot({ summary, draws }: { summary: BayesianSummary; draws: number[] }) {
  const points = summary.density,
    min = points[0].x,
    max = points[points.length - 1].x
  const peak = Math.max(...points.flatMap((point) => [point.prior, point.posterior])) || 1
  const path = (key: 'prior' | 'posterior') =>
    points
      .map(
        (point, index) =>
          `${index ? 'L' : 'M'} ${40 + ((point.x - min) / (max - min || 1)) * 580} ${170 - (point[key] / peak) * 140}`,
      )
      .join(' ')
  const bins = Array.from({ length: 36 }, () => 0)
  draws.forEach(
    (value) => bins[Math.max(0, Math.min(35, Math.floor(((value - min) / (max - min || 1)) * 36)))]++,
  )
  const drawPeak = Math.max(...bins, 1)
  return (
    <svg
      className="inference-histogram bayesian-plot"
      viewBox="0 0 640 210"
      role="img"
      aria-label={`Prior and posterior densities with ${draws.length} seeded posterior draws`}
    >
      {[0, 0.5, 1].map((f) => (
        <line key={f} x1="40" x2="625" y1={170 - f * 140} y2={170 - f * 140} className="approx-grid" />
      ))}
      {bins.map((count, index) => (
        <rect
          key={index}
          x={41 + index * 16.2}
          y={170 - (count / drawPeak) * 50}
          width="14"
          height={(count / drawPeak) * 50}
          fill="#d8d3fb"
          opacity=".75"
        />
      ))}
      <path d={path('prior')} fill="none" stroke="#8a94a5" strokeWidth="2" />
      <path d={path('posterior')} fill="none" stroke="#6254db" strokeWidth="2.5" />
      <line x1="40" x2="625" y1="170" y2="170" className="approx-axis" />
      <text x="40" y="196">
        {fmt(min, 3)}
      </text>
      <text x="625" y="196" textAnchor="end">
        {fmt(max, 3)}
      </text>
      <text x="48" y="17">
        Prior
      </text>
      <text x="92" y="17" fill="#6254db">
        Posterior
      </text>
      <text x="165" y="17" fill="#a69ce7">
        Seeded draws
      </text>
    </svg>
  )
}

export function InferenceWorkspace({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('interval'),
    [kind, setKind] = useState<'mean' | 'proportion'>('mean')
  const [mean, setMean] = useState('12.4'),
    [sd, setSd] = useState('3.1'),
    [n, setN] = useState('36'),
    [successes, setSuccesses] = useState('58')
  const [confidence, setConfidence] = useState('0.95'),
    [nullValue, setNullValue] = useState('12'),
    [alternative, setAlternative] = useState<Alternative>('two-sided')
  const [population, setPopulation] = useState<Population>('normal'),
    [simN, setSimN] = useState('30'),
    [repetitions, setRepetitions] = useState('2000')
  const [bayesModel, setBayesModel] = useState<'beta-binomial' | 'normal-normal'>('beta-binomial')
  const [priorA, setPriorA] = useState('2'),
    [priorB, setPriorB] = useState('2'),
    [bayesSuccesses, setBayesSuccesses] = useState('58'),
    [bayesTrials, setBayesTrials] = useState('100')
  const [bayesMean, setBayesMean] = useState('12.4'),
    [bayesSize, setBayesSize] = useState('36'),
    [knownSd, setKnownSd] = useState('3.1'),
    [credible, setCredible] = useState('0.95')
  const [bayesRepetitions, setBayesRepetitions] = useState('4000'),
    [seed, setSeed] = useState('20261230')
  const num = (value: string) => (value.trim() ? Number(value) : Number.NaN)
  const size = num(n),
    level = num(confidence),
    sampleMean = num(mean),
    sampleSd = num(sd),
    count = num(successes),
    nullNumber = num(nullValue)
  const interval = useMemo(() => {
    try {
      return kind === 'mean'
        ? { result: meanInterval({ mean: sampleMean, sd: sampleSd, n: size }, level) }
        : { result: proportionInterval(count, size, level) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Unable to calculate this interval.' }
    }
  }, [kind, sampleMean, sampleSd, size, level, count])
  const test = useMemo(() => {
    try {
      return kind === 'mean'
        ? { result: meanTest({ mean: sampleMean, sd: sampleSd, n: size }, nullNumber, alternative) }
        : { result: proportionTest(count, size, nullNumber, alternative) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Unable to calculate this test.' }
    }
  }, [kind, sampleMean, sampleSd, size, count, nullNumber, alternative])
  const simulation = useMemo(() => {
    try {
      return { result: simulateMeans(population, num(simN), num(repetitions)) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Unable to run this simulation.' }
    }
  }, [population, simN, repetitions])
  const bayes = useMemo(() => {
    try {
      return {
        result: bayesianSummary({
          model: bayesModel,
          priorA: num(priorA),
          priorB: num(priorB),
          successes: num(bayesSuccesses),
          trials: num(bayesTrials),
          sampleMean: num(bayesMean),
          sampleSize: num(bayesSize),
          knownSd: num(knownSd),
          level: num(credible),
        }),
      }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Unable to update this posterior.' }
    }
  }, [bayesModel, priorA, priorB, bayesSuccesses, bayesTrials, bayesMean, bayesSize, knownSd, credible])
  const posteriorSimulation = useMemo(() => {
    try {
      return bayes.result
        ? { result: simulatePosterior(bayes.result, num(bayesRepetitions), num(seed)) }
        : { error: bayes.error }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Unable to simulate posterior draws.' }
    }
  }, [bayes.result, bayes.error, bayesRepetitions, seed])
  const field = (label: string, value: string, set: (value: string) => void, step = 'any') => (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        step={step}
        value={value}
        onChange={(event) => set(event.target.value)}
      />
    </label>
  )
  const intervalResult = interval.result
  const testResult = test.result
  return (
    <Modal title="Statistical inference" onClose={onClose} extraWide>
      <div className="inference-workspace">
        <nav className="inference-tabs" aria-label="Inference tools">
          {(
            [
              ['interval', 'Confidence interval'],
              ['test', 'Hypothesis test'],
              ['simulation', 'Sampling simulation'],
              ['bayesian', 'Bayesian'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-current={tab === value ? 'page' : undefined}
              className={tab === value ? 'selected' : ''}
              onClick={() => setTab(value)}
            >
              {label}
            </button>
          ))}
        </nav>
        {tab === 'bayesian' ? (
          <>
            <div className="inference-controls bayesian-controls">
              <label>
                Model
                <select
                  value={bayesModel}
                  onChange={(event) => setBayesModel(event.target.value as typeof bayesModel)}
                >
                  <option value="beta-binomial">Beta–Binomial · proportion</option>
                  <option value="normal-normal">Normal–Normal · mean</option>
                </select>
              </label>
              {bayesModel === 'beta-binomial' ? (
                <>
                  {field('Prior α', priorA, setPriorA)}
                  {field('Prior β', priorB, setPriorB)}
                  {field('Successes', bayesSuccesses, setBayesSuccesses, '1')}
                  {field('Trials', bayesTrials, setBayesTrials, '1')}
                </>
              ) : (
                <>
                  {field('Prior mean μ₀', priorA, setPriorA)}
                  {field('Prior SD τ₀', priorB, setPriorB)}
                  {field('Sample mean x̄', bayesMean, setBayesMean)}
                  {field('Sample size n', bayesSize, setBayesSize, '1')}
                  {field('Known population SD σ', knownSd, setKnownSd)}
                </>
              )}
              <label>
                Credible level
                <select value={credible} onChange={(event) => setCredible(event.target.value)}>
                  <option value="0.90">90%</option>
                  <option value="0.95">95%</option>
                  <option value="0.99">99%</option>
                </select>
              </label>
              {field('Posterior draws', bayesRepetitions, setBayesRepetitions, '1')}
              {field('Seed', seed, setSeed, '1')}
            </div>
            {bayes.result && posteriorSimulation.result ? (
              <>
                <section className="inference-result" aria-live="polite">
                  <p>
                    {bayesModel === 'beta-binomial' ? 'Posterior for proportion p' : 'Posterior for mean μ'}
                  </p>
                  <strong>
                    [{fmt(bayes.result.interval.lower)}, {fmt(bayes.result.interval.upper)}]
                  </strong>
                  <div>
                    {fmt(num(credible) * 100, 3)}% equal tailed credible interval · posterior mean{' '}
                    {fmt(bayes.result.posterior.mean)} · posterior SD {fmt(bayes.result.posterior.sd)}
                  </div>
                </section>
                <section className="inference-sim-result">
                  <BayesianPlot summary={bayes.result} draws={posteriorSimulation.result.values} />
                  <div>
                    <span>
                      Prior mean <strong>{fmt(bayes.result.prior.mean)}</strong>
                    </span>
                    <span>
                      Posterior mean <strong>{fmt(bayes.result.posterior.mean)}</strong>
                    </span>
                    <span>
                      Simulated mean <strong>{fmt(posteriorSimulation.result.mean)}</strong>
                    </span>
                    <span>
                      Draw SD <strong>{fmt(posteriorSimulation.result.standardDeviation)}</strong>
                    </span>
                    <span>
                      Repetitions <strong>{fmt(num(bayesRepetitions), 6)}</strong>
                    </span>
                    <span>
                      Seed <strong>{posteriorSimulation.result.seed}</strong>
                    </span>
                  </div>
                </section>
                <Assumptions>
                  {bayesModel === 'beta-binomial'
                    ? [
                        'Beta(α, β) prior; conditional on p, observations are independent Bernoulli trials.',
                        `Posterior is Beta(${fmt(num(priorA) + num(bayesSuccesses), 5)}, ${fmt(num(priorB) + num(bayesTrials) - num(bayesSuccesses), 5)}).`,
                        'Equal tailed interval uses the posterior quantiles at (1 − level)/2 and (1 + level)/2. Draws use a seeded pseudorandom generator.',
                      ]
                    : [
                        'Normal prior for μ and normally distributed observations with known σ.',
                        'The sample mean is sufficient; posterior variance combines prior precision and n/σ².',
                        'The displayed interval is equal tailed under the Normal posterior. Seeded draws approximate that posterior.',
                      ]}
                </Assumptions>
              </>
            ) : (
              <p className="inference-error" role="alert">
                {posteriorSimulation.error || bayes.error}
              </p>
            )}
          </>
        ) : tab !== 'simulation' ? (
          <>
            <div className="inference-controls">
              <label>
                Parameter
                <select
                  value={kind}
                  onChange={(event) => setKind(event.target.value as 'mean' | 'proportion')}
                >
                  <option value="mean">Population mean μ</option>
                  <option value="proportion">Population proportion p</option>
                </select>
              </label>
              {kind === 'mean' ? (
                <>
                  {field('Sample mean x̄', mean, setMean)}
                  {field('Sample SD s', sd, setSd)}
                  {field('Sample size n', n, setN, '1')}
                </>
              ) : (
                <>
                  {field('Successes x', successes, setSuccesses, '1')}
                  {field('Sample size n', n, setN, '1')}
                </>
              )}
              {tab === 'interval' ? (
                <label>
                  Confidence level
                  <select value={confidence} onChange={(event) => setConfidence(event.target.value)}>
                    <option value="0.90">90%</option>
                    <option value="0.95">95%</option>
                    <option value="0.99">99%</option>
                  </select>
                </label>
              ) : (
                <>
                  {field(kind === 'mean' ? 'Null mean μ₀' : 'Null proportion p₀', nullValue, setNullValue)}
                  <label>
                    Alternative
                    <select
                      value={alternative}
                      onChange={(event) => setAlternative(event.target.value as Alternative)}
                    >
                      {alternatives.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>
            {tab === 'interval' ? (
              <>
                {intervalResult ? (
                  <section className="inference-result" aria-live="polite">
                    <p>
                      {confidence === '0.95' ? '95%' : `${fmt(level * 100, 3)}%`} confidence interval for{' '}
                      {kind === 'mean' ? 'μ' : 'p'}
                    </p>
                    <strong>
                      [{fmt(intervalResult.lower)}, {fmt(intervalResult.upper)}]
                    </strong>
                    <div>
                      {kind === 'mean' && 'standardError' in intervalResult
                        ? `Estimate ${fmt(sampleMean)} · SE ${fmt(intervalResult.standardError)} · t* ${fmt(intervalResult.critical)}`
                        : 'estimate' in intervalResult
                          ? `Estimate ${fmt(intervalResult.estimate)} · Wilson score interval · z* ${fmt(intervalResult.critical)}`
                          : ''}
                    </div>
                  </section>
                ) : (
                  <p className="inference-error" role="alert">
                    {interval.error}
                  </p>
                )}
                <Assumptions>
                  {kind === 'mean'
                    ? [
                        'A random or representative sample; observations are independent.',
                        `The population is approximately normal, or n = ${fmt(size, 3)} is large enough for the sample mean to be approximately normal.`,
                        'The population SD is unknown; this interval uses the sample SD and Student’s t distribution.',
                      ]
                    : [
                        'A random or representative sample; observations are independent.',
                        'Each observation has two outcomes and the success probability is constant.',
                        'Wilson score interval; no normal-approximation count threshold is required.',
                      ]}
                </Assumptions>
              </>
            ) : (
              <>
                {testResult ? (
                  <section className="inference-result" aria-live="polite">
                    <p>
                      Test statistic ·{' '}
                      {kind === 'mean' && 'degreesOfFreedom' in testResult
                        ? `t(${fmt(testResult.degreesOfFreedom, 3)})`
                        : 'z'}
                    </p>
                    <strong>{fmt(testResult.statistic)}</strong>
                    <div>
                      p-value <b>{fmt(testResult.pValue, 5)}</b> · α = 0.05
                    </div>
                    <div className="inference-conclusion">
                      {testResult.pValue < 0.05
                        ? 'Evidence against the null at α = 0.05.'
                        : 'Insufficient evidence to reject the null at α = 0.05.'}
                    </div>
                  </section>
                ) : (
                  <p className="inference-error" role="alert">
                    {test.error}
                  </p>
                )}
                <Assumptions>
                  {kind === 'mean'
                    ? [
                        'Random, independent observations; no severe outliers.',
                        `The population is approximately normal, or n = ${fmt(size, 3)} supports a normal approximation for the mean.`,
                        'Population SD is unknown, so the test uses Student’s t distribution with n − 1 degrees of freedom.',
                      ]
                    : [
                        'Random, independent binary outcomes with a constant success probability.',
                        `Normal test approximation requires np₀ = ${fmt(testResult && 'expectedSuccesses' in testResult ? testResult.expectedSuccesses : NaN)} and n(1−p₀) = ${fmt(testResult && 'expectedFailures' in testResult ? testResult.expectedFailures : NaN)} to be sufficiently large (commonly at least 10 each).`,
                        'The p-value uses the null proportion in the standard error.',
                      ]}
                </Assumptions>
              </>
            )}
          </>
        ) : (
          <>
            <div className="inference-simulation-controls">
              <label>
                Population
                <select
                  value={population}
                  onChange={(event) => setPopulation(event.target.value as Population)}
                >
                  <option value="normal">Normal · mean 0, SD 1</option>
                  <option value="uniform">Uniform · mean 0, SD 1</option>
                  <option value="exponential">Shifted exponential · mean 0, SD 1</option>
                </select>
              </label>
              {field('Sample size n', simN, setSimN, '1')}
              {field('Repetitions', repetitions, setRepetitions, '1')}
            </div>
            {simulation.result ? (
              <>
                <section className="inference-sim-result">
                  <SamplingPlot means={simulation.result.means} />
                  <div>
                    <span>
                      Simulated mean <strong>{fmt(simulation.result.mean)}</strong>
                    </span>
                    <span>
                      Observed SD of means <strong>{fmt(simulation.result.standardDeviation)}</strong>
                    </span>
                    <span>
                      Theoretical SE <strong>{fmt(simulation.result.theoreticalStandardError)}</strong>
                    </span>
                    <span>
                      Repetitions <strong>{fmt(Number(repetitions), 5)}</strong>
                    </span>
                  </div>
                </section>
                <Assumptions>
                  {[
                    'Independent draws from the selected population; each simulated sample is drawn independently.',
                    `Population mean is 0 and population SD is 1; the observed SD of sample means is compared with 1/√n = ${fmt(simulation.result.theoreticalStandardError)}.`,
                    'The shifted exponential population is skewed; the sample-mean shape approaches normality as n grows. This finite simulation can vary with its fixed seed.',
                  ]}
                </Assumptions>
              </>
            ) : (
              <p className="inference-error" role="alert">
                {simulation.error}
              </p>
            )}
          </>
        )}
        <p className="inference-note">
          Results depend on the stated sampling assumptions. A small p-value does not measure effect size or
          practical importance.
        </p>
      </div>
    </Modal>
  )
}
