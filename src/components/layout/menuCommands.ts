export type FlowchartDirectionCommand = 'TD' | 'LR' | 'BT' | 'RL';

export interface GridConfig {
  readonly visible: boolean;
  /** `'auto'` adapts contrast to Light/Dark mode; `'custom'` uses `customColor`. */
  readonly colorMode: 'auto' | 'custom';
  readonly customColor: string;
  /** Dot radius / size in px (`1` to `4`). */
  readonly size: number;
}

export const DEFAULT_GRID_CONFIG: GridConfig = {
  visible: true,
  colorMode: 'auto',
  customColor: '#64748b',
  size: 1.6,
};

const GRID_STORAGE_KEY = 'zd:grid-settings';

export function loadGridConfig(): GridConfig {
  if (typeof window === 'undefined') {
    return DEFAULT_GRID_CONFIG;
  }
  try {
    const raw = window.localStorage.getItem(GRID_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_GRID_CONFIG;
    }
    const parsed = JSON.parse(raw) as Partial<GridConfig>;
    const visible =
      typeof parsed.visible === 'boolean'
        ? parsed.visible
        : DEFAULT_GRID_CONFIG.visible;
    const colorMode =
      parsed.colorMode === 'custom' || parsed.colorMode === 'auto'
        ? parsed.colorMode
        : DEFAULT_GRID_CONFIG.colorMode;
    const customColor =
      typeof parsed.customColor === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(parsed.customColor)
        ? parsed.customColor
        : DEFAULT_GRID_CONFIG.customColor;
    const size =
      typeof parsed.size === 'number' &&
      Number.isFinite(parsed.size) &&
      parsed.size >= 0.8 &&
      parsed.size <= 4
        ? parsed.size
        : DEFAULT_GRID_CONFIG.size;

    return { visible, colorMode, customColor, size };
  } catch {
    return DEFAULT_GRID_CONFIG;
  }
}

export function saveGridConfig(config: GridConfig): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(GRID_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors for UI preferences
  }
}

export function resolveGridCssColor(config: GridConfig): string {
  if (config.colorMode === 'custom') {
    return config.customColor;
  }
  return 'color-mix(in srgb, var(--zd-node-border, #64748b) 45%, transparent)';
}

export type TopBarCommand =
  | { readonly type: 'toggle-left-sidebar' }
  | { readonly type: 'toggle-right-sidebar' }
  | { readonly type: 'zoom-in' }
  | { readonly type: 'zoom-out' }
  | { readonly type: 'fit-view' }
  | { readonly type: 'set-grid-config'; readonly config: GridConfig }
  | { readonly type: 'auto-layout' }
  | { readonly type: 'set-direction'; readonly direction: FlowchartDirectionCommand }
  | { readonly type: 'playback-toggle' }
  | { readonly type: 'playback-reset' }
  | { readonly type: 'playback-prev' }
  | { readonly type: 'playback-next' };

export const TOP_BAR_COMMAND_EVENT = 'zd:command' as const;

/**
 * Dispatches a decoupled UI command from the Top Bar to active workspace/playback
 * listeners without mutating frozen `src/core/contracts/**` store interfaces.
 */
export function dispatchTopBarCommand(command: TopBarCommand): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.dispatchEvent(
    new CustomEvent<TopBarCommand>(TOP_BAR_COMMAND_EVENT, { detail: command }),
  );
}

/**
 * Subscribes to `zd:command` events dispatched by `TopBar`.
 */
export function subscribeTopBarCommands(
  handler: (command: TopBarCommand) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const listener = (event: Event) => {
    const customEvent = event as CustomEvent<TopBarCommand>;
    if (customEvent.detail && typeof customEvent.detail.type === 'string') {
      handler(customEvent.detail);
    }
  };
  window.addEventListener(TOP_BAR_COMMAND_EVENT, listener);
  return () => window.removeEventListener(TOP_BAR_COMMAND_EVENT, listener);
}
