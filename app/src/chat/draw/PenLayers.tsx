import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import type { Point } from '@lilachat/shared';
import { strokePathOf, strokeWidthOf, type BoxSize } from './strokePath';

/** Minimum pencil step (share of the box) so a still finger is not thousands of points. */
const PEN_STEP = 0.004;

const AnimatedPath = Animated.createAnimatedComponent(Path);

export type Line = { color: string; width: number; points: Point[] };

/** Drawn lines over a sticker or a photo: one SVG the size of the box that does not take touches. */
export function StrokeLines({ lines, size }: { lines: readonly Line[]; size: BoxSize }) {
  if (!lines.length) return null;
  return (
    <Svg width={size.width} height={size.height} style={{ position: 'absolute' }} pointerEvents="none">
      {lines.map((line, index) => (
        <Path key={index} d={strokePathOf(line.points, size)} stroke={line.color} strokeWidth={strokeWidthOf(line.width, size)} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
    </Svg>
  );
}

/** The pencil: a finger line drawn live on the UI thread, handed over (as fractions of the box) when it lifts. */
export function PenOverlay({ size, color, width, onStroke }: { size: BoxSize; color: string; width: number; onStroke: (points: Point[]) => void }) {
  const points = useSharedValue<Point[]>([]);
  const path = useSharedValue('');
  const draw = Gesture.Pan()
    .minDistance(0)
    .onBegin((event) => {
      points.value = [{ x: event.x / size.width, y: event.y / size.height }];
      path.value = `M${event.x} ${event.y} L${event.x} ${event.y}`;
    })
    .onUpdate((event) => {
      const last = points.value[points.value.length - 1];
      const next = { x: event.x / size.width, y: event.y / size.height };
      if (last && Math.hypot(next.x - last.x, next.y - last.y) < PEN_STEP) return;
      points.value = [...points.value, next];
      path.value = `${path.value} L${event.x} ${event.y}`;
    })
    .onFinalize(() => {
      runOnJS(onStroke)(points.value);
      points.value = [];
      path.value = '';
    });
  const animatedProps = useAnimatedProps(() => ({ d: path.value }));
  return (
    <GestureDetector gesture={draw}>
      <View testID="lienzo-lapiz" style={{ position: 'absolute', width: size.width, height: size.height }}>
        <Svg width={size.width} height={size.height} pointerEvents="none">
          <AnimatedPath animatedProps={animatedProps} stroke={color} strokeWidth={strokeWidthOf(width, size)} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </View>
    </GestureDetector>
  );
}
