export type ReactNativePrimitiveSupportStatus = 'supported' | 'native-milestone';

export type ReactNativePrimitiveSupportCategory =
  | 'layout'
  | 'text-media'
  | 'form'
  | 'interactive'
  | 'app-structure'
  | 'chart'
  | 'data'
  | 'editing'
  | 'device-media';

export interface ReactNativePrimitiveSupportEntry {
  name: string;
  category: ReactNativePrimitiveSupportCategory;
  status: ReactNativePrimitiveSupportStatus;
  note?: string;
}

const supported = (
  name: string,
  category: ReactNativePrimitiveSupportCategory,
  note?: string,
): ReactNativePrimitiveSupportEntry => ({
  name,
  category,
  status: 'supported',
  ...(note ? { note } : {}),
});

const milestone = (
  name: string,
  category: ReactNativePrimitiveSupportCategory,
  note: string,
): ReactNativePrimitiveSupportEntry => ({
  name,
  category,
  status: 'native-milestone',
  note,
});

export const REACT_NATIVE_PRIMITIVE_SUPPORT: readonly ReactNativePrimitiveSupportEntry[] = [
  // Layout
  supported('box', 'layout'),
  supported('stack', 'layout'),
  supported('grid', 'layout'),
  supported('scroll', 'layout'),
  supported('divider', 'layout'),
  supported('spacer', 'layout'),

  // Text / media
  supported('text', 'text-media'),
  supported('image', 'text-media'),
  supported('icon', 'text-media'),

  // Forms
  supported('input', 'form'),
  supported('textarea', 'form'),
  supported('select', 'form'),
  supported('checkbox', 'form'),
  supported('toggle', 'form'),
  supported('slider', 'form'),
  supported('button', 'form'),

  // Interactive
  supported('touchable', 'interactive'),
  supported('list', 'interactive'),
  supported('modal', 'interactive'),
  supported('drawer', 'interactive'),
  supported('tabs', 'interactive'),
  supported('accordion', 'interactive'),
  supported('wizard', 'interactive'),

  // App structure
  supported('screen', 'app-structure'),
  supported('screen-outlet', 'app-structure'),
  supported('toast-container', 'app-structure'),
  supported('skeleton', 'app-structure'),

  // Native milestone primitives
  milestone('bar-chart', 'chart', 'Charts need a dedicated native chart adapter.'),
  milestone('line-chart', 'chart', 'Charts need a dedicated native chart adapter.'),
  milestone('pie-chart', 'chart', 'Charts need a dedicated native chart adapter.'),
  milestone('area-chart', 'chart', 'Charts need a dedicated native chart adapter.'),
  milestone('table', 'data', 'Large data tables need a native list/table interaction model.'),
  milestone('kanban-board', 'data', 'Kanban requires native drag and column virtualization.'),
  milestone('spatial-map', 'editing', 'Spatial editing needs native SVG, gestures, and hit-testing parity.'),
  milestone('file-upload', 'device-media', 'File picking requires a native document picker capability.'),
  milestone('camera', 'device-media', 'Camera capture requires a native camera capability.'),
  milestone('signature', 'device-media', 'Signature capture requires a native drawing surface.'),
  milestone('audio-player', 'device-media', 'Audio playback needs a native media adapter.'),
] as const;

const SUPPORT_BY_NAME = new Map(
  REACT_NATIVE_PRIMITIVE_SUPPORT.map((entry) => [entry.name, entry]),
);

export function getReactNativePrimitiveSupport(name: string): ReactNativePrimitiveSupportEntry | undefined {
  return SUPPORT_BY_NAME.get(name);
}
