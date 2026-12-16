import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View, type RefreshControlProps } from 'react-native';
import { ChartNoAxesColumn, RotateCw } from 'lucide-react-native';
import { origenDeEncuesta } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { useColores } from '../ui/tema';
import { agendaGet, type AgendaPoll } from './agendaApi';
import { PollBallot, pollModes, type PollBallotProps } from './PollBallot';
import { useAccionesDeEncuesta } from './useAccionesDeEncuesta';

type Props = {
  credential: Credential;
  /** It goes up when a poll is created: the list is asked again WITHOUT the skeleton (17/10/2026). */
  recarga: number;
  /** Voted, closed or deleted: the tab's counter changes. */
  onCambio?: () => void;
};

/** «Encuestas» (José 16/12, prototype `elista`): the polls of all my chats. Its title and its «+» are in the tab's header. */
export function PollsScreen({ credential, recarga, onCambio }: Props) {
  const [polls, setPolls] = useState<AgendaPoll[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const replace = (id: string, next: AgendaPoll | null) => {
    setPolls((before) => (before ?? []).flatMap((poll) => (poll.id !== id ? [poll] : next ? [next] : [])));
    onCambio?.();
  };
  const actions = useAccionesDeEncuesta({ jwt: credential.jwt, yo: credential.userId, reemplazar: replace, recargar: () => void load() });
  const { limpiarErrores: clearErrors } = actions;

  const load = useCallback(async () => {
    const response = await agendaGet<{ polls: AgendaPoll[] }>('/polls', credential.jwt);
    // Without a signal it is NOT «no polls»: what there was stays, and it says so.
    setFailed(!response.ok);
    if (!response.ok) return;
    setPolls(response.data.polls);
    // What failed before no longer counts against the new list.
    clearErrors();
  }, [credential.jwt]);
  useEffect(() => {
    void load();
  }, [load, recarga]);

  const refresh = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void load().finally(() => setRefreshing(false));
      }}
    />
  );
  const agenda = agendaPorTelefono();
  return (
    <View className="flex-1 bg-background" testID="pantalla-encuestas">
      {failed ? <RetryBand onRetry={() => void load()} /> : null}
      {polls === null ? (
        failed ? null : <LoadingCards />
      ) : polls.length === 0 ? (
        <NoPolls refresh={refresh} />
      ) : (
        <FlatList
          data={polls}
          keyExtractor={(poll) => poll.id}
          refreshControl={refresh}
          contentContainerStyle={{ gap: 12, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 24 }}
          renderItem={({ item: poll }) => (
            <PollCard
              poll={poll}
              me={credential.userId}
              agenda={agenda}
              busy={actions.ocupada === poll.id}
              error={actions.errores[poll.id]}
              onVote={(index) => void actions.votar(poll, index)}
              onClose={() => void actions.cerrar(poll)}
              onDelete={() => void actions.eliminar(poll)}
            />
          )}
        />
      )}
    </View>
  );
}

/** One poll of the list: which chat and who asked over the question (prototype `.pc`). */
function PollCard(props: PollBallotProps) {
  const { poll } = props;
  const source = origenDeEncuesta({ chat: poll.chat, autor: poll.autor, yo: props.me, agenda: props.agenda });
  const modes = pollModes(poll);
  return (
    <View testID={`encuesta-${poll.id}`} className="rounded-[26px] bg-surface px-4 pb-2 pt-4">
      {source ? <Text testID={`origen-${poll.id}`} numberOfLines={1} className="text-[13px] text-on-surface-variant">{source}</Text> : null}
      <Text className="text-[17px] font-extrabold leading-[22px] text-on-surface">{poll.question}</Text>
      {modes ? <Text className="mt-0.5 text-[13px] text-on-surface-variant">{modes}</Text> : null}
      <PollBallot {...props} />
    </View>
  );
}

function RetryBand({ onRetry }: { onRetry: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="encuestas-error" accessibilityRole="button" onPress={onRetry} className="mx-3 mb-3 min-h-[44px] flex-row items-center gap-2 rounded-2xl bg-error/10 px-4 py-3">
      <RotateCw size={16} color={colors.error} />
      <Text className="flex-1 text-[13px] text-error">No se pudo actualizar. Toca para reintentar.</Text>
    </Pressable>
  );
}

const LoadingCards = () => (
  <View testID="encuestas-cargando" className="gap-3 px-3 pt-1">
    {[0, 1].map((index) => <View key={index} className="h-48 rounded-[26px] bg-surface" />)}
  </View>
);

function NoPolls({ refresh }: { refresh: ReactElement<RefreshControlProps> }) {
  const colors = useColores();
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }} refreshControl={refresh}>
      <View testID="encuestas-vacio" className="flex-1 items-center justify-center px-8">
        <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10">
          <ChartNoAxesColumn size={28} color={colors.primary} />
        </View>
        <Text className="mt-4 text-lg font-semibold text-on-surface">Sin encuestas</Text>
        <Text className="mt-1 text-center text-sm leading-5 text-on-surface-variant">Pregúntale algo a un chat y deja que decidan.</Text>
      </View>
    </ScrollView>
  );
}
