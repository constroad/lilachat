import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useState, type ComponentProps } from 'react';
import { useBackCloses } from '../pwa/useBackCloses';

/** Radix's menu, which the phone's Back closes as it does every other layer (`backLayers`). */
export function MenuRoot({ open, onOpenChange, ...props }: ComponentProps<typeof DropdownMenu.Root>) {
  const [own, setOwn] = useState(false);
  const shown = open ?? own;
  const change = (next: boolean) => {
    setOwn(next);
    onOpenChange?.(next);
  };
  useBackCloses(shown, () => change(false));
  return <DropdownMenu.Root {...props} open={shown} onOpenChange={change} />;
}
