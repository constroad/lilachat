import { Text, View } from 'react-native';
import { SECTION_HEADER_CLASS, SECTION_LABEL_CLASS } from './oneUi';

/** The muted label over a card, in sentence case (prototype `.lbl`), and what goes at its right. */
export function SectionLabel({ title, aside, testID }: { title: string; aside?: string; testID?: string }) {
  return (
    <View testID={testID} className={`mx-3 ${SECTION_HEADER_CLASS}`}>
      <Text accessibilityRole="header" className={`flex-1 ${SECTION_LABEL_CLASS}`}>{title}</Text>
      {aside ? <Text className={SECTION_LABEL_CLASS}>{aside}</Text> : null}
    </View>
  );
}
