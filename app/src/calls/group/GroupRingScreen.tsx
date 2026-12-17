import { Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Modal } from '../../ui/Modal';
import { useMargenes } from '../../ui/useMargenes';
import { HangUpButton } from '../CallControls';
import { CallBackdrop, CallPerson } from '../CallStage';
import { DeslizarParaContestar } from '../DeslizarParaContestar';
import { ringText, type GroupRing } from './groupCallView';

/** Lying down there is no room for the face over the buttons (as in `CallScreen`). */
const SHORT_WINDOW = 500;

/** Someone started a call in one of my groups: it rings like a 1:1 one, decline or swipe to answer (José 17/12). */
export function GroupRingScreen(props: { ring: GroupRing; chatName: string; onJoin: () => void; onIgnore: () => void }) {
  const margins = useMargenes();
  const window = useWindowDimensions();
  const side = window.width > window.height && window.height < SHORT_WINDOW;
  const text = ringText(props.ring, props.chatName);
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={props.onIgnore}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="light" />
        <View testID="aviso-llamada-grupal" className="flex-1 bg-call-bottom">
          <CallBackdrop />
          <View className={side ? 'flex-1 flex-row items-center' : 'flex-1'} style={{ paddingTop: margins.cabecera, paddingBottom: margins.pie }}>
            <View className={side ? 'flex-1' : 'flex-1 pt-[12%]'}>
              <CallPerson name={text.title} caption={text.subtitle} />
            </View>
            <View className={`flex-row items-end justify-evenly ${side ? 'flex-1' : 'pb-12'}`}>
              <View className="items-center gap-2">
                <HangUpButton testID="btn-ignorar-llamada-grupal" label="Rechazar" size={72} onPress={props.onIgnore} />
                <Text className="text-[13px] text-on-call/80">Rechazar</Text>
              </View>
              <DeslizarParaContestar onContestar={props.onJoin} />
            </View>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
