import { Children, Fragment, type ReactNode } from 'react';
import { View } from 'react-native';
import { CARD_CLASS, ROW_LINE_CLASS } from './oneUi';

/**
 * The rows of a section in their card, with the prototype's fine line between
 * them, from where the text starts (José 16/12). A child that draws nothing
 * would leave a line of more: what is conditional is decided by the caller.
 */
export function CardRows({ children }: { children: ReactNode }) {
  return (
    <View className={CARD_CLASS}>
      {Children.toArray(children).map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? <View className={ROW_LINE_CLASS} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}
