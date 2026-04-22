type LatencyMode = 'fast' | 'medium' | 'slow';

type PromptInputProps = {
  prompt: string;
  onPromptChange: (value: string) => void;
  onGenerate: () => void;
  onSimulateLoad: () => void;
  onCancel: () => void;
  canGenerate: boolean;
  loading: boolean;
  latencyMode: LatencyMode;
  onLatencyChange: (mode: LatencyMode) => void;
};

export const PromptInput = ({
  prompt,
  onPromptChange,
  onGenerate,
  onSimulateLoad,
  onCancel,
  canGenerate,
  loading,
  latencyMode,
  onLatencyChange,
}: PromptInputProps) => (
  <section className="prompt-section">
    <label className="sr-only" htmlFor="prompt-input">
      Prompt
    </label>
    <input
      id="prompt-input"
      className="prompt-input"
      value={prompt}
      onChange={(event) => onPromptChange(event.target.value)}
      placeholder="Describe an image idea..."
    />
    <div className="action-row">
      <button className="generate-btn" onClick={onGenerate} disabled={!canGenerate}>
        {loading ? 'Regenerate' : 'Generate'}
      </button>
      <button className="simulate-btn" onClick={onSimulateLoad}>
        Simulate Load (+5 Users)
      </button>
      {loading ? (
        <button className="cancel-btn" onClick={onCancel}>
          Cancel
        </button>
      ) : null}
    </div>
    {loading ? <p className="streaming-indicator">Generating... (streaming results)</p> : null}
    <div className="latency-row" role="radiogroup" aria-label="Latency mode">
      <span>Latency:</span>
      {(['fast', 'medium', 'slow'] as const).map((mode) => (
        <button
          key={mode}
          className={`latency-chip ${latencyMode === mode ? 'selected' : ''}`}
          onClick={() => onLatencyChange(mode)}
          disabled={loading}
          aria-pressed={latencyMode === mode}
        >
          {mode[0].toUpperCase() + mode.slice(1)}
        </button>
      ))}
    </div>
  </section>
);
