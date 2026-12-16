import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { Zap } from 'lucide-react-native';
import { quickRepliesOnce, type QuickReply } from '@lilachat/shared';
import { insertIntoComposer } from '../../chat/composerInsert';
import { useColores } from '../../ui/tema';
import { fetchKnowledge } from './prospectsApi';

/**
 * The quick replies over a prospect's composer on the APK (IA link 346, prototype out_o9/v6), as the web's: a ⚡ chip
 * per FAQ Dali knows; a tap writes the answer into the field and never sends. Asked once per space while the app lives.
 */

const ICON = 15;

export function QuickReplies(props: { jwt: string; spaceId: string }) {
  const colors = useColores();
  const { jwt, spaceId } = props;
  const [replies, setReplies] = useState<QuickReply[]>([]);
  useEffect(() => {
    let alive = true;
    void quickRepliesOnce(spaceId, () => fetchKnowledge(jwt, spaceId)).then((found) => {
      if (alive) setReplies(found);
    });
    return () => {
      alive = false;
    };
  }, [jwt, spaceId]);
  if (replies.length === 0) return null;
  return (
    <ScrollView testID="respuestas-rapidas" horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 6, alignItems: 'center' }}>
      {replies.map((reply) => (
        <Pressable key={reply.id} testID={`respuesta-${reply.id}`} accessibilityRole="button" accessibilityHint={reply.text} onPress={() => insertIntoComposer(reply.text)} className="h-[34px] flex-row items-center gap-1 rounded-full border border-outline/20 bg-surface px-3">
          <Zap size={ICON} color={colors.primary} fill={colors.primary} />
          <Text className="text-[13px] font-bold text-on-surface">{reply.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
