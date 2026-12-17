import { useState } from 'react';
import { Shapes, ShieldCheck } from 'lucide-react';
import { SPACE_RUBROS, type ClientWorkspace } from '@lilachat/shared';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormRow, FormStack, FormSwitch, FormText, ROW_CONTROL } from '../ui/form/FormCard';
import { Overlay } from '../ui/Overlay';
import { SpaceLogo } from './SpaceLogo';
import { createSpace } from './spacesApi';

const NAME_MAX = 60;
const NAMELESS = 'Tu empresa';

/**
 * «Crea el espacio de tu empresa» (José 16/12, prototype `crear`): the name,
 * what it does and whether an admin approves who comes in with the code.
 * Whoever creates it is the owner; the logo is the initials until there is a
 * picture. The design's logo upload and «¿cuántas personas?» wait for a place
 * to keep them on the server.
 */
export function CreateSpaceDialog(props: { jwt: string; onCreated: (space: ClientWorkspace) => void; onJoinInstead: () => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [rubro, setRubro] = useState<string>(SPACE_RUBROS[0]);
  const [approval, setApproval] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const clean = name.trim();

  const create = async () => {
    if (!clean || busy) return;
    setBusy(true);
    const response = await createSpace(props.jwt, { name: clean, rubro, joinPolicy: approval ? 'approval' : 'open' });
    setBusy(false);
    if (!response.ok) return setError(response.message);
    props.onCreated(response.data.workspace);
  };

  return (
    <Overlay look="page" title="Crea el espacio de tu empresa" heading="" onClose={props.onClose} unsaved={Boolean(name)} footer={
      <>
        <FormError testId="error-formulario" centered text={error} />
        <Cta testId="btn-crear-espacio" className="mt-2" disabled={!clean} busy={busy} onClick={() => void create()}>{busy ? 'Creando…' : 'Crear espacio'}</Cta>
      </>
    }>
      <FormStack>
        <div className="px-2 pb-1">
          <h2 className="text-balance text-[30px] font-extrabold leading-[1.12] tracking-[-0.02em]">Crea el espacio de tu empresa</h2>
          <p className="mt-2 text-[15px] leading-[1.45] text-on-surface-variant">Serás el dueño. Lo personal de cada miembro no se ve aquí.</p>
        </div>
        <FormCard>
          <div className="flex min-h-[104px] items-center gap-4 px-4">
            <SpaceLogo space={{ name: clean || NAMELESS }} size={64} />
            <span className="min-w-0 flex-1">
              <span className={`line-clamp-2 break-words text-[19px] font-bold leading-snug ${clean ? '' : 'text-on-surface-variant'}`}>{clean || NAMELESS}</span>
              <span className="block text-sm text-on-surface-variant">El logo son sus iniciales hasta que subas una imagen</span>
            </span>
          </div>
        </FormCard>
        <FormCard>
          <FormText big testId="input-nombre-espacio" value={name} maxLength={NAME_MAX} autoFocus placeholder="Nombre de la empresa" onChange={(event) => { setName(event.target.value); setError(''); }} />
          <FormRow Icon={Shapes} title="Rubro" right={
            <select data-testid="select-rubro" aria-label="Rubro" value={rubro} onChange={(event) => setRubro(event.target.value)} className={ROW_CONTROL}>
              {SPACE_RUBROS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          } />
          <FormSwitch testId="toggle-aprobar" Icon={ShieldCheck} title="Aprobar a quien entre con el código" detail="Recibes una solicitud antes de que vea los canales." value={approval} onChange={setApproval} />
        </FormCard>
        <TextLink testId="crear-espacio-unirme" tone="accent" onClick={props.onJoinInstead}>¿Tienes un código? Unirme a una empresa</TextLink>
      </FormStack>
    </Overlay>
  );
}
