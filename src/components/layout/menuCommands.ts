export type FlowchartDirectionCommand = 'TD' | 'LR' | 'BT' | 'RL';

export type TopBarCommand =
  | { readonly type: 'toggle-sidebar' }
  | { readonly type: 'zoom-in' }
  | { readonly type: 'zoom-out' }
  | { readonly type: 'fit-view' }
  | { readonly type: 'toggle-grid' }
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
