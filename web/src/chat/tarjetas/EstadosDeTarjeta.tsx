/** What shows while the card loads, if it failed or if it is gone (W3c). */
export function TarjetaCargando() {
  return <div className="h-32 animate-pulse rounded-2xl bg-background motion-reduce:animate-none" />;
}

export function TarjetaQueNoEsta({ texto }: { texto: string }) {
  return <p className="px-1 text-[13px] italic text-on-surface-variant">{texto}</p>;
}

export function TarjetaConFallo({ texto, onReintentar }: { texto: string; onReintentar: () => void }) {
  return (
    <button type="button" onClick={onReintentar} className="min-h-[44px] w-full text-left text-[13px] leading-[18px] text-on-surface-variant hover:underline">
      {texto} Clic para reintentar.
    </button>
  );
}
