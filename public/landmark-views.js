import { GRAND_PALACE_SLOT } from './grand-palace-slot.js';
import { ARUN_CENTER } from './wat-arun-plan.js';

// Share placement with the geometry, so the view cannot drift off the model.
export const LANDMARK_VIEWS = {
  'grand-palace': { center: GRAND_PALACE_SLOT.anchor, zoom: 16.4, pitch: 60, bearing: -25 },
  'wat-arun': { center: ARUN_CENTER, zoom: 17.65, pitch: 56, bearing: 25 },
};

export function landmarkViewFor(id, canvasHeight) {
  const view = LANDMARK_VIEWS[id];
  // A 67 m tower at the larger preset clips behind the task strip on
  // short maps. Keep the same subject, axis and pitch; change only scale.
  return id === 'wat-arun' && canvasHeight < 400 ? { ...view, zoom: 17 } : view;
}
