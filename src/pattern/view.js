// One group of controls always describes the layers currently drawn, even
// after a session is restored with both analyses.
export function viewingPatterns({ pattern, mode, analysisView, analysis }) {
  if (!pattern || mode === 'INSPECT' || mode === 'ADD_DEPTH') return false;
  return mode === 'PATTERN' || analysisView === 'pattern' || !analysis?.fissureMask;
}

export function inspectingFeatures(state) {
  return state.mode === 'PATTERN' && state.patternInspector && state.patternEdit?.tool === 'review';
}

export function visibleFeature(object, layers) {
  if (object.status === 'rejected') return layers.rejected;
  return object.source === 'detector' ? layers.show : layers.added;
}
