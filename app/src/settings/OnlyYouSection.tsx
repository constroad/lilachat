import { useState } from 'react';
import { CloudUpload, EyeOff } from 'lucide-react-native';
import { FilaDeAjuste, GrupoDeAjustes } from '../ui/FilaDeAjuste';
import { Rotulo } from '../ui/Rotulo';
import { IncognitoScreen } from './IncognitoScreen';
import { useIsSuperadmin } from './useIsSuperadmin';

/**
 * «Solo tú», at the foot of «Ayuda y versión» (José 16/12): what only the creator
 * and the operators have — «Ver incógnitos» (José 13/11: here, not in the space
 * switcher) and the dump of the whole base (FL10). Nothing shows for anyone else.
 */
export function OnlyYouSection(props: { jwt: string; operator: boolean; onServerBackup: () => void; onEnter: (spaceId: string) => void }) {
  const isSuperadmin = useIsSuperadmin(props.jwt);
  const [listing, setListing] = useState(false);
  if (!isSuperadmin && !props.operator) return null;
  return (
    <>
      <Rotulo>Solo tú</Rotulo>
      <GrupoDeAjustes>
        {isSuperadmin ? <FilaDeAjuste testID="btn-incognitos" icono={EyeOff} titulo="Ver incógnitos" detalle="Los espacios donde estás oculto · solo lees" onPress={() => setListing(true)} /> : null}
        {props.operator ? <FilaDeAjuste testID="btn-respaldo" icono={CloudUpload} titulo="Respaldo del servidor" detalle="La base entera, cada noche · operadores" onPress={props.onServerBackup} /> : null}
      </GrupoDeAjustes>
      <IncognitoScreen
        visible={listing}
        jwt={props.jwt}
        onEnter={(spaceId) => {
          setListing(false);
          props.onEnter(spaceId);
        }}
        onClose={() => setListing(false)}
      />
    </>
  );
}
