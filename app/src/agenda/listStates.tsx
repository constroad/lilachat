import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { RotateCw, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { useColores } from '../ui/tema';

/** Pull to refresh, for either view of «Pendientes». */
export function usePullToRefresh(load: () => Promise<void>) {
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    void load().finally(() => setRefreshing(false));
  };
  return <RefreshControl refreshing={refreshing} onRefresh={refresh} />;
}

/** It could not be brought up to date: what there is stays, and a tap tries again. */
export function RetryBand({ testID, text, onPress }: { testID: string; text: string; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} className="mx-4 mt-3 min-h-[48px] flex-row items-center gap-2 rounded-3xl bg-error/10 px-4 py-3">
      <RotateCw size={16} color={colors.error} />
      <Text className="min-w-0 flex-1 text-[14px] font-semibold text-error">{text}</Text>
    </Pressable>
  );
}

/** Two sections on their way, in their place. */
export function ListLoading({ testID }: { testID?: string }) {
  return (
    <View testID={testID} accessibilityLabel="Cargando" className="gap-6 px-4 pt-12">
      <View className="h-16 rounded-[26px] bg-surface" />
      <View className="h-32 rounded-[26px] bg-surface" />
    </View>
  );
}

export function EmptyList(props: { testID: string; Icon: LucideIcon; title: string; text: string; refresh: React.ComponentProps<typeof ScrollView>['refreshControl'] }) {
  const colors = useColores();
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }} refreshControl={props.refresh}>
      <View className="flex-1 items-center justify-center px-8 py-8" testID={props.testID}>
        <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10">
          <props.Icon size={28} color={colors.primary} />
        </View>
        <Text className="mt-4 text-center text-[20px] font-extrabold text-on-surface">{props.title}</Text>
        <Text className="mt-1 text-center text-[15px] leading-[22px] text-on-surface-variant">{props.text}</Text>
      </View>
    </ScrollView>
  );
}

const LIST_CONTENT = { gap: 12, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 32 } as const;

export function SectionsList({ testID, refresh, children }: { testID?: string; refresh: React.ComponentProps<typeof ScrollView>['refreshControl']; children: ReactNode }) {
  return (
    <ScrollView testID={testID} contentContainerStyle={LIST_CONTENT} refreshControl={refresh}>
      {children}
    </ScrollView>
  );
}
