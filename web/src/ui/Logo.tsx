import { ObrixMark } from './ObrixMark';

/** The static Obrix mark (headers, rails, legal pages). The drawn one is `<ObrixMark draw>`. */
export function Logo({ size = 28 }: { size?: number }) {
  return <ObrixMark size={size} />;
}
