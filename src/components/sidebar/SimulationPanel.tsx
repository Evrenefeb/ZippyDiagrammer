import { useState, type DragEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  PlayCircle,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useDiagramStore, type BoundDiagramStore } from '@/app/store';
import type { AnimationEffect, SimulationStep } from '@/core/schema';
import { useI18n } from '@/i18n';

export interface SimulationPanelProps {
  readonly store?: BoundDiagramStore;
  readonly className?: string;
}

export function SimulationPanel({
  store = useDiagramStore,
  className = '',
}: SimulationPanelProps) {
  const simulationSteps = store((state) => state.simulationSteps);
  const parsedDiagram = store((state) => state.parsedDiagram);
  const selectedElementId = store((state) => state.selectedElementId);
  const playbackMode = store((state) => state.playbackMode);
  const setPlaybackMode = store((state) => state.setPlaybackMode);
  const addSimulationStep = store((state) => state.addSimulationStep);
  const updateSimulationStep = store((state) => state.updateSimulationStep);
  const removeSimulationStep = store((state) => state.removeSimulationStep);
  const reorderSimulationSteps = store((state) => state.reorderSimulationSteps);
  const { t } = useI18n();
  const S = t.simulationPanel;
  const effectOptions: readonly {
    readonly value: AnimationEffect;
    readonly label: string;
  }[] = [
    { value: 'highlight', label: S.effects.highlight },
    { value: 'flow', label: S.effects.flow },
    { value: 'pulse', label: S.effects.pulse },
    { value: 'glow', label: S.effects.glow },
    { value: 'fade', label: S.effects.fade },
    { value: 'dash', label: S.effects.dash },
  ];

  const [draggedStepId, setDraggedStepId] = useState<string | null>(null);
  const [dragOverStepId, setDragOverStepId] = useState<string | null>(null);

  const availableElements = parsedDiagram?.elements ?? [];

  const handleAddStep = () => {
    const defaultTargetId =
      selectedElementId ??
      availableElements[0]?.zdId ??
      'flowchart:node:A';

    const matchedEl = availableElements.find(
      (el) => el.zdId === defaultTargetId,
    );
    const defaultEffect: AnimationEffect =
      matchedEl?.kind === 'edge' || matchedEl?.kind === 'message'
        ? 'flow'
        : 'highlight';

    addSimulationStep(
      {
        targetId: defaultTargetId,
        effect: defaultEffect,
        durationMs: 1200,
      },
      'system',
    );

    if (playbackMode !== 'simulation') {
      setPlaybackMode('simulation');
    }
  };

  const handleDeleteAllSteps = () => {
    for (const step of [...simulationSteps]) {
      removeSimulationStep(step.id, 'system');
    }
  };

  const handleMoveStep = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= simulationSteps.length) {
      return;
    }
    const ids = simulationSteps.map((s) => s.id);
    const currentId = ids[index];
    const swapId = ids[targetIndex];
    if (!currentId || !swapId) {
      return;
    }
    ids[index] = swapId;
    ids[targetIndex] = currentId;
    reorderSimulationSteps(ids, 'system');
  };

  const handleDragStart = (
    event: DragEvent<HTMLElement>,
    stepId: string,
  ) => {
    setDraggedStepId(stepId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', stepId);
  };

  const handleDragOver = (
    event: DragEvent<HTMLElement>,
    overStepId: string,
  ) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverStepId !== overStepId) {
      setDragOverStepId(overStepId);
    }
  };

  const handleDrop = (
    event: DragEvent<HTMLElement>,
    targetStepId: string,
  ) => {
    event.preventDefault();
    const sourceId =
      draggedStepId || event.dataTransfer.getData('text/plain');
    setDraggedStepId(null);
    setDragOverStepId(null);

    if (!sourceId || sourceId === targetStepId) {
      return;
    }

    const ids = simulationSteps.map((s) => s.id);
    const fromIndex = ids.indexOf(sourceId);
    const toIndex = ids.indexOf(targetStepId);
    if (fromIndex < 0 || toIndex < 0) {
      return;
    }

    ids.splice(fromIndex, 1);
    ids.splice(toIndex, 0, sourceId);
    reorderSimulationSteps(ids, 'system');
  };

  const handleDragEnd = () => {
    setDraggedStepId(null);
    setDragOverStepId(null);
  };

  const handleCaptionCommit = (step: SimulationStep, trimmedValue: string) => {
    updateSimulationStep(
      step.id,
      { caption: trimmedValue.length > 0 ? trimmedValue : undefined },
      'system',
    );
  };

  const handleDurationChange = (step: SimulationStep, rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    if (!Number.isFinite(parsed)) {
      return;
    }
    const clamped = Math.min(60_000, Math.max(100, parsed));
    updateSimulationStep(step.id, { durationMs: clamped }, 'system');
  };

  return (
    <section
      aria-label="Simulation Steps Editor"
      data-testid="simulation-panel"
      className={`flex h-full flex-col gap-4 overflow-y-auto bg-slate-950 p-4 text-slate-100 ${className}`.trim()}
    >
      <header className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <PlayCircle className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold tracking-tight text-slate-100">
            {S.title}
          </h2>
          <span
            data-testid="simulation-step-count-badge"
            className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-300"
          >
            {simulationSteps.length}
          </span>
        </div>

        <button
          type="button"
          data-testid="delete-all-simulation-steps-btn"
          disabled={simulationSteps.length === 0}
          onClick={handleDeleteAllSteps}
          title={S.deleteAllTitle}
          className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-950/40 px-2.5 py-1 text-xs font-medium text-rose-300 transition hover:border-rose-500/60 hover:bg-rose-950/80 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{S.deleteAll}</span>
        </button>
      </header>

      {simulationSteps.length === 0 ? (
        <div className="flex flex-col gap-3">
          <div
            data-testid="simulation-empty-state"
            className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-slate-800 bg-slate-900/40 px-4 py-8 text-center"
          >
            <Sparkles className="h-6 w-6 text-slate-500" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-300">
                {S.emptyTitle}
              </p>
              <p className="text-[11px] leading-relaxed text-slate-500">
                {S.emptyHintBefore}{' '}
                <strong className="text-slate-400">{S.emptyHintAction}</strong>{' '}
                {S.emptyHintMiddle}{' '}
                <strong className="text-slate-400">+</strong>{' '}
                {S.emptyHintAfter}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="add-simulation-step-btn"
            aria-label={S.addStepAria}
            onClick={handleAddStep}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-700/80 bg-slate-900/30 py-3.5 text-slate-400 transition hover:border-indigo-500/70 hover:bg-indigo-950/30 hover:text-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <ol
            data-testid="simulation-step-list"
            className="flex flex-col gap-2.5"
          >
          {simulationSteps.map((step, index) => {
            const isDragging = draggedStepId === step.id;
            const isDragOver =
              dragOverStepId === step.id && draggedStepId !== step.id;
            const hasCurrentTargetInList = availableElements.some(
              (el) => el.zdId === step.targetId,
            );

            return (
              <li
                key={step.id}
                data-testid={`simulation-step-card-${index}`}
                draggable
                onDragStart={(e) => handleDragStart(e, step.id)}
                onDragOver={(e) => handleDragOver(e, step.id)}
                onDrop={(e) => handleDrop(e, step.id)}
                onDragEnd={handleDragEnd}
                className={`rounded-xl border p-3 transition ${
                  isDragOver
                    ? 'border-amber-400 bg-slate-900/90 ring-1 ring-amber-400/50'
                    : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                } ${isDragging ? 'opacity-50' : 'opacity-100'}`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      title={S.dragToReorderTitle}
                      className="cursor-grab text-slate-500 hover:text-slate-300 active:cursor-grabbing"
                    >
                      <GripVertical className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-amber-500/15 px-1.5 text-[11px] font-semibold text-amber-300">
                      {index + 1}
                    </span>
                    <code className="max-w-[175px] truncate rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-sky-300">
                      {step.targetId}
                    </code>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`${S.stepTargetAriaPrefix} ${index + 1} ${S.moveUpAria}`}
                      disabled={index === 0}
                      onClick={() => handleMoveStep(index, -1)}
                      className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${S.stepTargetAriaPrefix} ${index + 1} ${S.moveDownAria}`}
                      disabled={index === simulationSteps.length - 1}
                      onClick={() => handleMoveStep(index, 1)}
                      className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${S.stepTargetAriaPrefix} ${index + 1} ${S.deleteStepAria}`}
                      onClick={() => removeSimulationStep(step.id, 'system')}
                      className="rounded p-1 text-slate-400 transition hover:bg-rose-950/70 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {/* Target data-zd-id selector */}
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      {S.targetLabel}
                    </span>
                    {availableElements.length > 0 ? (
                      <select
                        aria-label={`${S.stepTargetAriaPrefix} ${index + 1} ${S.targetLabel}`}
                        value={step.targetId}
                        onChange={(e) =>
                          updateSimulationStep(
                            step.id,
                            { targetId: e.target.value },
                            'system',
                          )
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                      >
                        {!hasCurrentTargetInList && (
                          <option value={step.targetId}>
                            {step.targetId} {S.customTargetSuffix}
                          </option>
                        )}
                        {availableElements.map((el) => (
                          <option key={el.zdId} value={el.zdId}>
                            [{el.kind}] {el.label || el.zdId} ({el.zdId})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        aria-label={`${S.stepTargetAriaPrefix} ${index + 1} ${S.targetLabel}`}
                        value={step.targetId}
                        onChange={(e) => {
                          const nextTarget = e.target.value.trim();
                          if (nextTarget.length > 0) {
                            updateSimulationStep(
                              step.id,
                              { targetId: nextTarget },
                              'system',
                            );
                          }
                        }}
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                      />
                    )}
                  </label>

                  {/* Effect & Duration row */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-400">
                        {S.effectLabel}
                      </span>
                      <select
                        aria-label={`${S.stepTargetAriaPrefix} ${index + 1} ${S.stepEffectAriaPrefix}`}
                        value={step.effect}
                        onChange={(e) =>
                          updateSimulationStep(
                            step.id,
                            { effect: e.target.value as AnimationEffect },
                            'system',
                          )
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                      >
                        {effectOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-400">
                        {S.durationLabel}
                      </span>
                      <input
                        type="number"
                        min={100}
                        max={60000}
                        step={100}
                        aria-label={`${S.stepTargetAriaPrefix} ${index + 1} ${S.stepDurationAriaPrefix}`}
                        value={step.durationMs}
                        onChange={(e) =>
                          handleDurationChange(step, e.target.value)
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                      />
                    </label>
                  </div>

                  {/* Optional Caption input */}
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      {S.captionLabel}
                    </span>
                    <CaptionInput
                      value={step.caption ?? ''}
                      ariaLabel={`${S.stepTargetAriaPrefix} ${index + 1} ${S.stepCaptionAriaPrefix}`}
                      placeholder={S.captionPlaceholder}
                      onCommit={(nextValue) =>
                        handleCaptionCommit(step, nextValue)
                      }
                    />
                  </label>
                </div>
              </li>
            );
          })}
          </ol>

          <button
            type="button"
            data-testid="add-simulation-step-btn"
            aria-label={S.addStepAria}
            title={S.addStepAria}
            onClick={handleAddStep}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-700/80 bg-slate-900/30 py-3.5 text-slate-400 transition hover:border-indigo-500/70 hover:bg-indigo-950/30 hover:text-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}

function CaptionInput({
  value,
  ariaLabel,
  placeholder,
  onCommit,
}: {
  readonly value: string;
  readonly ariaLabel: string;
  readonly placeholder: string;
  readonly onCommit: (nextValue: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [isFocused, setIsFocused] = useState(false);

  const displayValue = isFocused ? draft : value;

  return (
    <input
      type="text"
      maxLength={500}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={displayValue}
      onFocus={() => {
        setDraft(value);
        setIsFocused(true);
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setIsFocused(false);
        const trimmed = draft.trim();
        if (trimmed !== value) {
          onCommit(trimmed);
        }
      }}
      className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
    />
  );
}
