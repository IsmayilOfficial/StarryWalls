import { useCallback, useReducer } from "react";
import { StudioHistoryEntry, StudioSnapshot } from "../types/wallpaper";

const MAX_HISTORY_ENTRIES = 60;

export interface UpdateStudioOptions {
  label: string;
  coalesceKey?: string;
  coalesceMs?: number;
}

interface BurstState {
  key: string;
  timestamp: number;
}

interface StudioHistoryReducerState {
  past: StudioHistoryEntry[];
  present: StudioSnapshot;
  future: StudioHistoryEntry[];
  activeBurst: BurstState | null;
}

type StudioHistoryAction =
  | {
      type: "UPDATE";
      updater: (prev: StudioSnapshot) => StudioSnapshot;
      label: string;
      coalesceKey?: string;
      coalesceMs: number;
      now: number;
    }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "RESET"; snapshot: StudioSnapshot };

export function areStudioSnapshotsEqual(a: StudioSnapshot, b: StudioSnapshot): boolean {
  return (
    a.prompt === b.prompt &&
    a.stylePreset === b.stylePreset &&
    a.deviceCategory === b.deviceCategory &&
    a.selectedDeviceId === b.selectedDeviceId &&
    a.customWidth === b.customWidth &&
    a.customHeight === b.customHeight &&
    a.autoEnhance === b.autoEnhance &&
    a.blendInspiration === b.blendInspiration &&
    a.highResMode === b.highResMode &&
    a.postProcess.blurPx === b.postProcess.blurPx &&
    a.postProcess.dimPercent === b.postProcess.dimPercent &&
    a.postProcess.vignette === b.postProcess.vignette &&
    a.postProcess.focalX === b.postProcess.focalX &&
    a.postProcess.focalY === b.postProcess.focalY &&
    a.postProcess.showSafeZoneOverlay === b.postProcess.showSafeZoneOverlay &&
    a.postProcess.artisticFilter === b.postProcess.artisticFilter &&
    a.postProcess.impastoPreview === b.postProcess.impastoPreview &&
    a.postProcess.impastoIntensity === b.postProcess.impastoIntensity &&
    a.postProcess.watermarkEnabled === b.postProcess.watermarkEnabled &&
    a.postProcess.watermarkPosition === b.postProcess.watermarkPosition &&
    a.postProcess.watermarkOpacity === b.postProcess.watermarkOpacity
  );
}

function studioHistoryReducer(
  state: StudioHistoryReducerState,
  action: StudioHistoryAction
): StudioHistoryReducerState {
  switch (action.type) {
    case "UPDATE": {
      const nextPresent = action.updater(state.present);
      if (areStudioSnapshotsEqual(state.present, nextPresent)) {
        return state;
      }

      const canCoalesce =
        Boolean(action.coalesceKey) &&
        state.activeBurst !== null &&
        state.activeBurst.key === action.coalesceKey &&
        action.now - state.activeBurst.timestamp <= action.coalesceMs &&
        state.past.length > 0;

      if (canCoalesce && action.coalesceKey) {
        return {
          ...state,
          present: nextPresent,
          future: [],
          activeBurst: { key: action.coalesceKey, timestamp: action.now },
        };
      }

      const nextPast = [
        ...state.past,
        {
          snapshot: state.present,
          label: action.label,
          timestamp: action.now,
        },
      ].slice(-MAX_HISTORY_ENTRIES);

      return {
        past: nextPast,
        present: nextPresent,
        future: [],
        activeBurst: action.coalesceKey
          ? { key: action.coalesceKey, timestamp: action.now }
          : null,
      };
    }

    case "UNDO": {
      if (state.past.length === 0) return state;
      const previousEntry = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      const nextFuture: StudioHistoryEntry[] = [
        {
          snapshot: state.present,
          label: previousEntry.label,
          timestamp: Date.now(),
        },
        ...state.future,
      ].slice(0, MAX_HISTORY_ENTRIES);

      return {
        past: nextPast,
        present: previousEntry.snapshot,
        future: nextFuture,
        activeBurst: null,
      };
    }

    case "REDO": {
      if (state.future.length === 0) return state;
      const nextEntry = state.future[0];
      const nextFuture = state.future.slice(1);
      const nextPast: StudioHistoryEntry[] = [
        ...state.past,
        {
          snapshot: state.present,
          label: nextEntry.label,
          timestamp: Date.now(),
        },
      ].slice(-MAX_HISTORY_ENTRIES);

      return {
        past: nextPast,
        present: nextEntry.snapshot,
        future: nextFuture,
        activeBurst: null,
      };
    }

    case "RESET": {
      return {
        past: [],
        present: action.snapshot,
        future: [],
        activeBurst: null,
      };
    }
  }
}

export function useStudioHistory(initialSnapshot: StudioSnapshot) {
  const [state, dispatch] = useReducer(studioHistoryReducer, {
    past: [],
    present: initialSnapshot,
    future: [],
    activeBurst: null,
  });

  const updateStudio = useCallback(
    (
      updater: (prev: StudioSnapshot) => StudioSnapshot,
      options: UpdateStudioOptions
    ) => {
      dispatch({
        type: "UPDATE",
        updater,
        label: options.label,
        coalesceKey: options.coalesceKey,
        coalesceMs: options.coalesceMs ?? 700,
        now: Date.now(),
      });
    },
    []
  );

  const undo = useCallback(() => {
    dispatch({ type: "UNDO" });
  }, []);

  const redo = useCallback(() => {
    dispatch({ type: "REDO" });
  }, []);

  const resetHistory = useCallback((snapshot: StudioSnapshot) => {
    dispatch({ type: "RESET", snapshot });
  }, []);

  const undoLabel =
    state.past.length > 0 ? state.past[state.past.length - 1].label : null;
  const redoLabel = state.future.length > 0 ? state.future[0].label : null;

  return {
    studio: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    undoCount: state.past.length,
    redoCount: state.future.length,
    undoLabel,
    redoLabel,
    updateStudio,
    undo,
    redo,
    resetHistory,
  };
}
