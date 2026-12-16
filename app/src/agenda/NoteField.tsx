import { View } from 'react-native';
import { LinkPreviewWhileTyping } from '../chat/LinkPreviewWhileTyping';
import { FormText } from '../ui/form/FormCard';

/**
 * What it is about, with the preview of its link as in the chat (pending 65a). `flush` is read by
 * `FormCard`: the line over it starts at the edge, as over any text field.
 */
export function NoteField(props: { flush: true; testID: string; placeholder: string; value: string; onChange: (text: string) => void; jwt: string }) {
  return (
    <View>
      <FormText testID={props.testID} placeholder={props.placeholder} value={props.value} onChangeText={props.onChange} multiline />
      <View testID="vista-previa-formulario">
        <LinkPreviewWhileTyping text={props.value} jwt={props.jwt} />
      </View>
    </View>
  );
}
