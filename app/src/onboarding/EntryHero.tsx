import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { ObrixMark } from '../ui/ObrixMark';
import type { MarkAnswer } from '../ui/markAnswer';

const STILL: MarkAnswer = {};

/**
 * The top of every screen of the way in (José 16/12, prototype `.hero`): the mark drawing itself and
 * answering, what the screen asks and one line. `mark` takes its place when there is more to draw.
 */
export function EntryHero(props: { size: number; title: string; text: string; /** In ink, on its own line: the email or the number. */ strong?: string; answer?: MarkAnswer; mark?: ReactNode; testID?: string }) {
  return (
    <View testID={props.testID} className="items-center px-3 pb-3 pt-1">
      {props.mark ?? <ObrixMark tamano={props.size} motion="draw" answer={props.answer ?? STILL} />}
      <Text accessibilityRole="header" className="mt-5 text-center text-[27px] font-extrabold leading-[32px] tracking-tight text-on-surface">{props.title}</Text>
      <Text className="mt-2 text-center text-[15px] leading-[22px] text-on-surface-variant">
        {props.text}
        {props.strong ? <Text className="font-bold text-on-surface">{`\n${props.strong}`}</Text> : null}
      </Text>
    </View>
  );
}
