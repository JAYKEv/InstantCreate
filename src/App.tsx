import { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';
import { ImageGrid } from './components/ImageGrid';
import { PromptInput } from './components/PromptInput';

type ImageState = {
  id: number;
  url: string | null;
  loading: boolean;
};

type Job = {
  id: number;
  userId: string;
  prompt: string;
  priority: number;
  timestamp: number;
  source: 'generate' | 'remix';
};

type JobRun = {
  images: ImageState[];
  firstImageTimeMs: number | null;
  totalGenerationTimeMs: number | null;
  status: 'running' | 'completed' | 'cancelled';
};

const BASE_DELAYS = [400, 800, 1200, 1600];
const LATENCY_MULTIPLIER = {
  fast: 0.75,
  medium: 1,
  slow: 1.5,
} as const;
const PRIORITY = {
  normal: 1,
  high: 10,
} as const;
const MAX_WORKERS = 2;
const SELF_USER_ID = 'you';
const SAMPLE_PROMPTS = [
  'a neon cyberpunk skyline at dusk',
  'cinematic robot portrait in studio light',
  'cozy cabin in a snowy forest',
  'futuristic sports car concept render',
  'underwater city with glowing coral towers',
  'minimalist product photo of smart glasses',
  'anime-style hero in rain',
  'surreal desert with floating islands',
];

type LatencyMode = keyof typeof LATENCY_MULTIPLIER;

const createPlaceholderImages = (): ImageState[] =>
  Array.from({ length: 4 }, (_, index) => ({
    id: index + 1,
    url: null,
    loading: true,
  }));

function App() {
  const [prompt, setPrompt] = useState('');
  const [latencyMode, setLatencyMode] = useState<LatencyMode>('medium');
  const [interrupted, setInterrupted] = useState(false);
  const [queue, setQueue] = useState<Job[]>([]);
  const [currentJob, setCurrentJob] = useState<Job | null>(null);
  const [activeJobs, setActiveJobs] = useState<Job[]>([]);
  const [jobRuns, setJobRuns] = useState<Record<number, JobRun>>({});
  const [jobLookup, setJobLookup] = useState<Record<number, Job>>({});
  const [displayedJobId, setDisplayedJobId] = useState<number | null>(null);
  const timeoutsRef = useRef<Map<number, number[]>>(new Map());
  const cancelledJobsRef = useRef<Set<number>>(new Set());
  const userSeedRef = useRef(1);
  const activeJobsRef = useRef<Job[]>([]);

  const clearJobTimers = useCallback((jobId: number) => {
    const timers = timeoutsRef.current.get(jobId) ?? [];
    timers.forEach((timerId) => window.clearTimeout(timerId));
    timeoutsRef.current.delete(jobId);
  }, []);

  const updateRunImage = useCallback((jobId: number, index: number) => {
    setJobRuns((prev) => {
      const run = prev[jobId];
      if (!run) {
        return prev;
      }

      return {
        ...prev,
        [jobId]: {
          ...run,
          images: run.images.map((image, imageIndex) =>
            imageIndex === index
              ? {
                  ...image,
                  loading: false,
                  url: `https://picsum.photos/300?random=${Math.random()}`,
                }
              : image,
          ),
        },
      };
    });
  }, []);

  const finishJob = useCallback((jobId: number, status: JobRun['status']) => {
    setActiveJobs((prev) => prev.filter((job) => job.id !== jobId));
    setJobRuns((prev) => {
      const run = prev[jobId];
      if (!run) {
        return prev;
      }
      return {
        ...prev,
        [jobId]: {
          ...run,
          status,
        },
      };
    });
    clearJobTimers(jobId);
  }, [clearJobTimers]);

  const runGeneration = useCallback(
    (job: Job) => {
      cancelledJobsRef.current.delete(job.id);
      setActiveJobs((prev) => {
        const next = [...prev, job];
        activeJobsRef.current = next;
        return next;
      });
      setCurrentJob(job);
      setJobRuns((prev) => ({
        ...prev,
        [job.id]: {
          images: createPlaceholderImages(),
          firstImageTimeMs: null,
          totalGenerationTimeMs: null,
          status: 'running',
        },
      }));
      setDisplayedJobId(job.id);

      const timers: number[] = [];
      const startTime = Date.now();
      const multiplier = LATENCY_MULTIPLIER[latencyMode];

      BASE_DELAYS.forEach((delay, index) => {
        const timerId = window.setTimeout(() => {
          if (cancelledJobsRef.current.has(job.id)) {
            return;
          }

          updateRunImage(job.id, index);

          if (index === 0) {
            setJobRuns((prev) => {
              const run = prev[job.id];
              if (!run) {
                return prev;
              }
              return {
                ...prev,
                [job.id]: {
                  ...run,
                  firstImageTimeMs: Date.now() - startTime,
                },
              };
            });
          }

          if (index === BASE_DELAYS.length - 1) {
            setJobRuns((prev) => {
              const run = prev[job.id];
              if (!run) {
                return prev;
              }
              return {
                ...prev,
                [job.id]: {
                  ...run,
                  totalGenerationTimeMs: Date.now() - startTime,
                },
              };
            });
            finishJob(job.id, 'completed');
          }
        }, delay * multiplier);
        timers.push(timerId);
      });

      timeoutsRef.current.set(job.id, timers);
    },
    [finishJob, latencyMode, updateRunImage],
  );

  const cancelJob = useCallback((jobId: number) => {
    cancelledJobsRef.current.add(jobId);
    finishJob(jobId, 'cancelled');
  }, [finishJob]);

  const cancelNormalActiveJobs = useCallback(() => {
    const lowPriorityActive = activeJobsRef.current.filter((job) => job.priority < PRIORITY.high);
    lowPriorityActive.forEach((job) => cancelJob(job.id));
  }, [cancelJob]);

  const addToQueue = useCallback(
    (jobPrompt: string, priority: number, source: Job['source'], userId: string) => {
      const trimmedPrompt = jobPrompt.trim();
      if (!trimmedPrompt) {
        return;
      }

      const newJob: Job = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        userId,
        prompt: trimmedPrompt,
        priority,
        timestamp: Date.now(),
        source,
      };

      if (priority >= PRIORITY.high) {
        setInterrupted(true);
        cancelNormalActiveJobs();
      }

      setJobLookup((prev) => ({ ...prev, [newJob.id]: newJob }));
      setQueue((prev) => {
        const baseQueue = priority >= PRIORITY.high ? prev.filter((job) => job.priority >= PRIORITY.high) : prev;
        return [...baseQueue, newJob].sort((a, b) => b.priority - a.priority || a.timestamp - b.timestamp);
      });
    },
    [cancelNormalActiveJobs],
  );

  const enqueueGenerate = useCallback(() => {
    addToQueue(prompt, PRIORITY.normal, 'generate', SELF_USER_ID);
  }, [addToQueue, prompt]);

  const enqueueRemix = useCallback(() => {
    addToQueue(prompt, PRIORITY.high, 'remix', SELF_USER_ID);
  }, [addToQueue, prompt]);

  const simulateLoad = useCallback(() => {
    Array.from({ length: 5 }).forEach((_, index) => {
      const userId = `user_${userSeedRef.current + index}`;
      const samplePrompt = SAMPLE_PROMPTS[(userSeedRef.current + index) % SAMPLE_PROMPTS.length];
      addToQueue(samplePrompt, PRIORITY.normal, 'generate', userId);
    });
    userSeedRef.current += 5;
  }, [addToQueue]);

  const cancelGeneration = useCallback(() => {
    setInterrupted(true);
    setQueue((prev) => prev.filter((job) => job.userId !== SELF_USER_ID));
    activeJobsRef.current
      .filter((job) => job.userId === SELF_USER_ID)
      .forEach((job) => cancelJob(job.id));
  }, [cancelJob]);

  useEffect(() => {
    activeJobsRef.current = activeJobs;
    setCurrentJob(activeJobs.length > 0 ? activeJobs[0] : null);
  }, [activeJobs]);

  useEffect(() => {
    if (queue.length === 0) {
      return;
    }
    const availableSlots = MAX_WORKERS - activeJobs.length;
    if (availableSlots <= 0) {
      return;
    }

    const nextJobs = queue.slice(0, availableSlots);
    setQueue((prev) => prev.slice(nextJobs.length));
    nextJobs.forEach((job) => runGeneration(job));
  }, [activeJobs.length, queue, runGeneration]);

  useEffect(
    () => () => {
      timeoutsRef.current.forEach((_, jobId) => clearJobTimers(jobId));
      timeoutsRef.current.clear();
    },
    [clearJobTimers],
  );

  const displayedRun = displayedJobId !== null ? jobRuns[displayedJobId] : null;
  const displayedJob = displayedJobId !== null ? jobLookup[displayedJobId] : null;
  const images = displayedRun?.images ?? createPlaceholderImages();
  const loading = activeJobs.some((job) => job.userId === SELF_USER_ID);
  const processingSummary = activeJobs.slice(0, 2).map((job) => ({
    id: job.id,
    userId: job.userId,
    prompt: job.prompt,
    priority: job.priority,
  }));

  const truncatePrompt = (text: string) => (text.length > 42 ? `${text.slice(0, 42)}...` : text);

  return (
    <div className="app-shell">
      <main className="app-main">
        <h1>InstantCreate ⚡</h1>
        <p className="tagline">Simulating latency — optimizing perceived speed</p>
        <PromptInput
          prompt={prompt}
          onPromptChange={setPrompt}
          onGenerate={enqueueGenerate}
          onSimulateLoad={simulateLoad}
          onCancel={cancelGeneration}
          canGenerate={Boolean(prompt.trim())}
          loading={loading}
          latencyMode={latencyMode}
          onLatencyChange={setLatencyMode}
        />
        <section className="metrics-panel" aria-live="polite">
          <p className="system-title">System Status</p>
          <p>
            Workers: <strong>{activeJobs.length} / {MAX_WORKERS} active</strong>
          </p>
          <p>
            Queue: <strong>{queue.length} pending</strong>
          </p>
          <p>
            Processing:{' '}
            <strong>
              {processingSummary.length > 0
                ? processingSummary.map((job) => `${job.userId} - "${truncatePrompt(job.prompt)}"`).join(' | ')
                : 'Idle'}
            </strong>
          </p>
          <p>
            Displaying:{' '}
            <strong>
              {displayedJob ? `${displayedJob.userId} (${displayedJob.priority >= PRIORITY.high ? 'High' : 'Normal'})` : 'No job selected'}
            </strong>
          </p>
          <p>
            Time to first image:{' '}
            <strong>{displayedRun?.firstImageTimeMs !== null && displayedRun?.firstImageTimeMs !== undefined ? `${displayedRun.firstImageTimeMs}ms` : '—'}</strong>
          </p>
          <p>
            Total generation time:{' '}
            <strong>
              {displayedRun?.totalGenerationTimeMs !== null && displayedRun?.totalGenerationTimeMs !== undefined
                ? `${(displayedRun.totalGenerationTimeMs / 1000).toFixed(2)}s`
                : '—'}
            </strong>
          </p>
          {interrupted ? <p className="interrupt-note">Previous generation was interrupted.</p> : null}
        </section>
        {currentJob ? (
          <p className="display-subtitle">
            Current worker focus: <strong>{currentJob.userId}</strong> - "{truncatePrompt(currentJob.prompt)}"
          </p>
        ) : null}
        <ImageGrid images={images} onRemix={enqueueRemix} />
      </main>
    </div>
  );
}

export default App;
