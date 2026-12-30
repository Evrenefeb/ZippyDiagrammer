export interface LocaleMeta {
  /** BCP-47 primary language subtag (e.g. 'tr', 'en', 'de'). */
  readonly code: string;
  /** Native display name shown in the language dropdown (e.g. 'Türkçe', 'English'). */
  readonly nativeName: string;
  /** Short uppercase badge (e.g. 'TR', 'EN'). */
  readonly shortLabel: string;
}

export interface ShortcutGroupText {
  readonly title: string;
  readonly items: readonly {
    readonly keys: string;
    readonly description: string;
  }[];
}

export interface LocaleDictionary {
  readonly meta: LocaleMeta;
  readonly topBar: {
    readonly brandName: string;
    readonly mainMenuAria: string;
    readonly languageMenuAria: string;
    readonly languageTooltip: string;
    readonly projectNameInputAria: string;
    readonly diagramNameInputAria: string;
    readonly projectDiagramsMenuAria: string;
    readonly menus: {
      readonly file: string;
      readonly edit: string;
      readonly diagram: string;
      readonly view: string;
      readonly run: string;
      readonly help: string;
    };
    readonly file: {
      readonly newProject: string;
      readonly savedProjects: string;
      readonly noSavedProjects: string;
      readonly saveProject: string;
      readonly saving: string;
      readonly renameProject: string;
      readonly importProject: string;
      readonly exportProject: string;
      readonly exportProjectJson: string;
      readonly exportProjectMd: string;
      readonly deleteProject: string;
      readonly diagramsSuffix: string;
      readonly copySuffix: string;
    };
    readonly edit: {
      readonly undo: string;
      readonly redo: string;
      readonly copyMermaid: string;
      readonly deleteSelected: string;
      readonly autoLayout: string;
      readonly clearAnimations: string;
      readonly clearSimulations: string;
    };
    readonly diagram: {
      readonly type: string;
      readonly flowchart: string;
      readonly sequence: string;
      readonly classDiagram: string;
      readonly newDiagram: string;
      readonly importDiagram: string;
      readonly exportDiagram: string;
      readonly exportJson: string;
      readonly exportMd: string;
      readonly exportSvg: string;
      readonly exportNaiveTxt: string;
      readonly exportNaiveMd: string;
      readonly copyPrompt: string;
      readonly direction: string;
      readonly directions: {
        readonly TD: string;
        readonly LR: string;
        readonly BT: string;
        readonly RL: string;
      };
      readonly templates: string;
      readonly templateLabels: {
        readonly apiAuthSequence: string;
        readonly microserviceFlow: string;
        readonly approvalErrorFlow: string;
      };
      readonly resetDefault: string;
      readonly projectDiagramsHeading: string;
      readonly addNewFlowchart: string;
      readonly addNewSequence: string;
    };
    readonly view: {
      readonly toggleLeftSidebar: string;
      readonly toggleRightSidebar: string;
      readonly appearance: string;
      readonly lightMode: string;
      readonly darkMode: string;
      readonly zoomIn: string;
      readonly zoomOut: string;
      readonly fitView: string;
      readonly gridMenu: string;
      readonly gridVisible: string;
      readonly gridColorHeading: string;
      readonly gridCustomColor: string;
      readonly gridSizeHeading: string;
      readonly gridReset: string;
      readonly gridColors: {
        readonly auto: string;
        readonly slateLight: string;
        readonly slateDark: string;
        readonly sky: string;
        readonly white: string;
      };
      readonly gridSizes: {
        readonly thin: string;
        readonly normal: string;
        readonly thick: string;
        readonly extraThick: string;
      };
      readonly showMetadata: string;
      readonly fullscreen: string;
    };
    readonly run: {
      readonly modeAnimation: string;
      readonly modeSimulation: string;
      readonly playPause: string;
      readonly stopReset: string;
      readonly prevStep: string;
      readonly nextStep: string;
      readonly toggleAutoRun: string;
    };
    readonly help: {
      readonly shortcuts: string;
      readonly mermaidGuide: string;
      readonly about: string;
    };
    readonly quick: {
      readonly renameProjectTooltip: string;
      readonly renameDiagramTooltip: string;
      readonly switchToLight: string;
      readonly switchToDark: string;
      readonly save: string;
      readonly cancel: string;
    };
    readonly toasts: {
      readonly saved: string;
      readonly projectImported: string;
      readonly projectImportError: string;
      readonly mermaidCopied: string;
      readonly promptCopied: string;
    };
    readonly confirm: {
      readonly cancel: string;
      readonly confirm: string;
      readonly deleteProjectTitle: string;
      readonly deleteProjectMessage: string;
      readonly clearAnimationsTitle: string;
      readonly clearAnimationsMessage: string;
      readonly clearSimulationsTitle: string;
      readonly clearSimulationsMessage: string;
      readonly resetTemplateTitle: string;
      readonly resetTemplateMessage: string;
    };
  };
  readonly shell: {
    readonly leftPanelAria: string;
    readonly leftTabsAria: string;
    readonly projectTab: string;
    readonly simulationTab: string;
    readonly resizeLeftAria: string;
    readonly resizeRightAria: string;
    readonly rightPanelAria: string;
    readonly resizeSplitAria: string;
  };
  readonly projectPanel: {
    readonly loading: string;
    readonly renameProjectTitle: string;
    readonly save: string;
    readonly cancel: string;
    readonly diagramCountSuffix: string;
    readonly addDiagram: string;
    readonly stepCountSuffix: string;
    readonly renameDiagram: string;
    readonly duplicateDiagram: string;
    readonly deleteDiagram: string;
  };
  readonly simulationPanel: {
    readonly title: string;
    readonly deleteAll: string;
    readonly deleteAllTitle: string;
    readonly emptyTitle: string;
    readonly emptyHintBefore: string;
    readonly emptyHintAction: string;
    readonly emptyHintMiddle: string;
    readonly emptyHintAfter: string;
    readonly addStepAria: string;
    readonly dragToReorderTitle: string;
    readonly targetLabel: string;
    readonly customTargetSuffix: string;
    readonly effectLabel: string;
    readonly durationLabel: string;
    readonly captionLabel: string;
    readonly captionPlaceholder: string;
    readonly moveUpAria: string;
    readonly moveDownAria: string;
    readonly deleteStepAria: string;
    readonly stepTargetAriaPrefix: string;
    readonly stepEffectAriaPrefix: string;
    readonly stepDurationAriaPrefix: string;
    readonly stepCaptionAriaPrefix: string;
    readonly effects: {
      readonly highlight: string;
      readonly flow: string;
      readonly pulse: string;
      readonly glow: string;
      readonly fade: string;
      readonly dash: string;
    };
  };
  readonly playbackDock: {
    readonly modeSelectorAria: string;
    readonly animationMode: string;
    readonly simulationMode: string;
    readonly run: string;
    readonly stop: string;
    readonly stopAria: string;
    readonly autoRun: string;
    readonly effectCountSuffix: string;
    readonly prev: string;
    readonly play: string;
    readonly pause: string;
    readonly next: string;
    readonly resetAria: string;
    readonly resetTitle: string;
  };
  readonly syntaxError: {
    readonly heading: string;
    readonly lineLabel: string;
    readonly columnLabel: string;
    readonly undoButton: string;
  };
  readonly importModal: {
    readonly title: string;
    readonly subtitle: string;
    readonly closeAria: string;
    readonly formatTabsAria: string;
    readonly jsonTab: string;
    readonly markdownTab: string;
    readonly copyPrompt: string;
    readonly copied: string;
    readonly uploadFile: string;
    readonly jsonTextareaAria: string;
    readonly markdownTextareaAria: string;
    readonly fileReadError: string;
    readonly clipboardError: string;
    readonly jsonParseErrorPrefix: string;
    readonly mermaidSyntaxErrorPrefix: string;
    readonly linePrefix: string;
    readonly missingMermaidBlockError: string;
    readonly unsupportedDiagramHeaderError: string;
    readonly validationErrorTitle: string;
    readonly validPrefix: string;
    readonly effectSuffix: string;
    readonly stepSuffix: string;
    readonly cancel: string;
    readonly submit: string;
  };
  readonly codeEditor: {
    readonly regionAria: string;
    readonly headerTitle: string;
    readonly validBadge: string;
    readonly invalidBadge: string;
    readonly syncingBadge: string;
    readonly lineCountSuffix: string;
    readonly hideMetaTooltip: string;
    readonly showMetaTooltip: string;
    readonly hiddenMetaCountAriaSuffix: string;
  };
  readonly previewPanel: {
    readonly regionAria: string;
    readonly headerTitle: string;
    readonly zoomOutTitle: string;
    readonly zoomOutAria: string;
    readonly zoomInTitle: string;
    readonly zoomInAria: string;
    readonly fitTitle: string;
    readonly fitAria: string;
  };
  readonly helpModals: {
    readonly closeAria: string;
    readonly copy: string;
    readonly copied: string;
    readonly mermaidIntroBefore: string;
    readonly mermaidIntroAfter: string;
    readonly mermaidSnippets: {
      readonly flowchartTitle: string;
      readonly sequenceTitle: string;
    };
    readonly aboutTagline: string;
    readonly aboutDescription: string;
    readonly localPrivacyNote: string;
    readonly shortcutGroups: readonly ShortcutGroupText[];
  };
  readonly flowchartPalette: {
    readonly openPaletteTitle: string;
    readonly collapsePaletteTitle: string;
    readonly paletteLabel: string;
    readonly autoArrange: string;
    readonly directionHeading: string;
    readonly directionAria: string;
    readonly edgesHeading: string;
    readonly edgesAria: string;
    readonly edgeRoutings: {
      readonly curved: string;
      readonly straight: string;
      readonly step: string;
    };
    readonly addNodeHeading: string;
    readonly clickToPlace: string;
    readonly shapes: {
      readonly rect: { readonly short: string; readonly full: string };
      readonly round: { readonly short: string; readonly full: string };
      readonly stadium: { readonly short: string; readonly full: string };
      readonly circle: { readonly short: string; readonly full: string };
      readonly rhombus: { readonly short: string; readonly full: string };
      readonly hexagon: { readonly short: string; readonly full: string };
      readonly subroutine: { readonly short: string; readonly full: string };
      readonly cylinder: { readonly short: string; readonly full: string };
      readonly parallelogram: { readonly short: string; readonly full: string };
      readonly subgraph: { readonly short: string; readonly full: string };
    };
    readonly clickToPlaceHintBefore: string;
    readonly clickToPlaceHintAfter: string;
    readonly selectionHeading: string;
    readonly deleteSelectedTitle: string;
    readonly reshapeNodeHeading: string;
    readonly changeShapeAria: string;
    readonly colorsHeading: string;
    readonly fillColor: string;
    readonly borderColor: string;
    readonly textColor: string;
    readonly groupIntoSubgraphHeading: string;
    readonly groupIntoSubgraphAria: string;
    readonly topLevelOption: string;
    readonly lineStyleHeading: string;
    readonly edgeStyleAria: string;
    readonly lineStyles: {
      readonly solid: string;
      readonly dotted: string;
      readonly thick: string;
      readonly open: string;
      readonly invisible: string;
    };
    readonly sourceTipHeading: string;
    readonly sourceTipAria: string;
    readonly targetTipHeading: string;
    readonly targetTipAria: string;
    readonly arrowheads: {
      readonly none: string;
      readonly arrow: string;
      readonly circle: string;
      readonly cross: string;
    };
    readonly reverseDirection: string;
    readonly animationBtn: string;
    readonly simulationBtn: string;
    readonly selectConnected: string;
    readonly selectConnectedTitle: string;
    readonly growSelection: string;
    readonly growSelectionTitle: string;
    readonly copySelection: string;
    readonly duplicateSelection: string;
    readonly pasteCopiedNodes: string;
    readonly editSubgraphTitleAria: string;
    readonly helpFooter: string;
  };
  readonly sequenceEditor: {
    readonly splitterAria: string;
    readonly hideEditorTitle: string;
    readonly showEditorTitle: string;
    readonly hideEditorBtn: string;
    readonly showEditorBtn: string;
    readonly participantsHeading: string;
    readonly autonumber: string;
    readonly addParticipant: string;
    readonly addActor: string;
    readonly participantOption: string;
    readonly actorOption: string;
    readonly moveLeftAria: string;
    readonly moveRightAria: string;
    readonly deleteParticipantAriaSuffix: string;
    readonly editParticipantNameAria: string;
    readonly doubleClickRenameTitle: string;
    readonly participantKindAriaSuffix: string;
    readonly participantTip: string;
    readonly timelineHeading: string;
    readonly addMessageBtn: string;
    readonly addNoteBtn: string;
    readonly addFragmentBtn: string;
    readonly emptyTimeline: string;
    readonly msgBadge: string;
    readonly noteBadge: string;
    readonly fragBadge: string;
    readonly senderAria: string;
    readonly arrowKindAria: string;
    readonly receiverAria: string;
    readonly activationAria: string;
    readonly activateOption: string;
    readonly deactivateOption: string;
    readonly messagePlaceholder: string;
    readonly notePlacementAria: string;
    readonly noteOver: string;
    readonly noteLeftOf: string;
    readonly noteRightOf: string;
    readonly primaryParticipantAria: string;
    readonly secondaryParticipantAria: string;
    readonly singleParticipantOption: string;
    readonly notePlaceholder: string;
    readonly fragmentKindAria: string;
    readonly conditionPlaceholder: string;
    readonly branchConditionPlaceholder: string;
    readonly addBranchPrefix: string;
    readonly addBranchSuffix: string;
    readonly inlineMessageBtn: string;
    readonly inlineNoteBtn: string;
    readonly inlineFragmentBtn: string;
    readonly moveUpAria: string;
    readonly moveDownAria: string;
    readonly deleteItemAria: string;
    readonly arrows: {
      readonly solidArrow: string;
      readonly dottedArrow: string;
      readonly solidLine: string;
      readonly dottedLine: string;
      readonly solidCross: string;
      readonly dottedCross: string;
      readonly solidOpen: string;
      readonly dottedOpen: string;
    };
  };
  readonly canvasToolbar: {
    readonly toolbarAria: string;
    readonly multiToolbarAria: string;
    readonly canvasAria: string;
    readonly controlsAria: string;
    readonly selectToolAria: string;
    readonly selectToolTitle: string;
    readonly panToolAria: string;
    readonly panToolTitle: string;
    readonly zoomOutTitle: string;
    readonly zoomInTitle: string;
    readonly fitViewTitle: string;
    readonly resetZoomTitle: string;
    readonly kinds: {
      readonly node: string;
      readonly edge: string;
      readonly participant: string;
      readonly message: string;
      readonly subgraph: string;
    };
    readonly defaultNewNodeLabel: string;
    readonly newNodePlaceholder: string;
    readonly addBtn: string;
    readonly editLabelPlaceholder: string;
    readonly emptyLabelError: string;
    readonly saveBtn: string;
    readonly cancelAria: string;
    readonly removeAnimation: string;
    readonly addConnectedNode: string;
    readonly editLabel: string;
    readonly chooseAnimation: string;
    readonly addToSimulation: string;
    readonly delete: string;
    readonly clearSelectionAria: string;
    readonly clearSelectionTitle: string;
    readonly selectedSuffix: string;
  };
}
