import { ObrixMark } from './ObrixMark';

/**
 * The static Obrix mark (headers, lock and update screens), the SAME geometry as the icon
 * (`shared/src/marca.ts`). The one that draws itself is `<ObrixMark motion="draw">`.
 */
export function Logo({ tamano = 28 }: { tamano?: number }) {
  return <ObrixMark tamano={tamano} />;
}
