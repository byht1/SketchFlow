export type { Recognition, RecognitionLabel, Recognizer, RecognizedShapeKind } from './types.ts';
export { MIN_CONFIDENCE } from './types.ts';
export { HeuristicRecognizer, THRESHOLDS, fitClosedShapes } from './heuristic.ts';
export type { ShapeFit } from './heuristic.ts';
export { combineArrow, COMBINE_DISTANCE, COMBINE_WINDOW_MS } from './combine.ts';
export type { RecentLine } from './combine.ts';
export { labelOf } from './label.ts';
export {
  CONNECTOR_THRESHOLDS,
  connectorFrom,
  findHeadAtEnd,
  shaftOk,
  shaftShape,
} from './connector.ts';
export type { HeadFit, PathRecognition, ShaftShape } from './connector.ts';
export { groupOutlines, joinStrokes, JOIN_DISTANCE, MAX_OUTLINE_STROKES } from './group.ts';
export type { ChainPart, OutlineGroup } from './group.ts';
