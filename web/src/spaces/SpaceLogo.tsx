import { useState } from 'react';
import { spaceInitials, type ClientWorkspace } from '@lilachat/shared';

/** A space's square logo: its picture, or its initials on the theme's ink (prototype `spLogo`, 16/12), also when the picture fails. */
export function SpaceLogo({ space, size, radius }: { space: Pick<ClientWorkspace, 'name' | 'logoUrl'>; size: number; /** px; about a third of the side by default. */ radius?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const style = { width: size, height: size, borderRadius: radius ?? size * 0.31 };
  if (space.logoUrl && failed !== space.logoUrl) return <img src={space.logoUrl} alt="" style={style} onError={() => setFailed(space.logoUrl ?? null)} className="shrink-0 object-cover" />;
  return (
    <span aria-hidden style={{ ...style, fontSize: size * 0.33 }} className="grid shrink-0 place-items-center bg-on-surface font-extrabold text-surface">
      {spaceInitials(space.name)}
    </span>
  );
}
