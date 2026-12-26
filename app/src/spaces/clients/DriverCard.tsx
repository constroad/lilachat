import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy, ExternalLink, MessageCircle, Phone, PhoneOff } from 'lucide-react-native';
import { NO_DRIVER_PHONE, type DriverContact } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { MONO_FONT } from '../../ui/monoFont';

/** How long «copied» shows on the phone's button before it reads «copy» again. */
const COPIED_MS = 1500;
const FACT_ROW = 'min-h-[52px] flex-row items-center justify-between gap-3 border-t border-outline/15';

const openLink = (url: string) => void Linking.openURL(url).catch(() => undefined);

function CopyPhone({ phone }: { phone: string }) {
  const colors = useColores();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const Icon = copied ? Check : Copy;
  return (
    <Pressable testID="chofer-copiar" accessibilityRole="button" accessibilityLabel={copied ? 'Copiado' : 'Copiar el celular'} onPress={() => void Clipboard.setStringAsync(phone).then(() => setCopied(true))} hitSlop={6} className="h-11 w-11 items-center justify-center rounded-full bg-surface-variant">
      <Icon size={18} color={copied ? colors.primary : colors['on-surface-variant']} />
    </Pressable>
  );
}

/** «Llamar» filled, «WhatsApp» tonal: 56 dp, side by side (pm-02). WhatsApp only when the number is a mobile. */
function ContactButtons({ contact }: { contact: DriverContact }) {
  const colors = useColores();
  return (
    <View className="flex-row gap-2.5 pt-3">
      {contact.callUrl ? (
        <Pressable testID="chofer-llamar" accessibilityRole="button" onPress={() => openLink(contact.callUrl!)} className="min-h-[56px] flex-1 flex-row items-center justify-center gap-2 rounded-full bg-primary px-4">
          <Phone size={20} color={colors['on-primary']} />
          <Text className="text-[16px] font-extrabold text-on-primary">Llamar</Text>
        </Pressable>
      ) : null}
      {contact.whatsappUrl ? (
        <Pressable testID="chofer-whatsapp" accessibilityRole="button" onPress={() => openLink(contact.whatsappUrl!)} className="min-h-[56px] flex-1 flex-row items-center justify-center gap-2 rounded-full bg-surface-variant px-4">
          <MessageCircle size={20} color={colors['en-linea']} />
          <Text className="text-[16px] font-extrabold text-on-surface">WhatsApp</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** pm-03: no phone, so no buttons to fake; the notice and, when there is one, Portal's page. */
function NoPhone({ portalUrl }: { portalUrl?: string }) {
  const colors = useColores();
  return (
    <View className="gap-2.5 pt-3">
      <View testID="chofer-sin-telefono" className="min-h-[64px] flex-row items-center gap-3 rounded-[18px] bg-surface-variant px-4 py-3">
        <PhoneOff size={22} color={colors['on-surface-variant']} />
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-bold text-on-surface">{NO_DRIVER_PHONE.title}</Text>
          <Text className="text-[13px] text-on-surface-variant">{NO_DRIVER_PHONE.hint}</Text>
        </View>
      </View>
      {portalUrl ? (
        <Pressable testID="chofer-portal" accessibilityRole="button" onPress={() => openLink(portalUrl)} className="min-h-[56px] flex-row items-center justify-center gap-2 rounded-full border border-primary px-4">
          <ExternalLink size={18} color={colors.primary} />
          <Text className="text-[15px] font-bold text-primary">Abrir en el Portal</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The dispatch's driver (José 26/12, designs pm-02 and pm-03): his initials, name and unit, the phone with copy, the
 * license, and «Llamar» and «WhatsApp»; without a phone, the notice instead of the buttons.
 */
export function DriverCard({ contact, portalUrl }: { contact: DriverContact; portalUrl?: string }) {
  return (
    <View testID="ficha-chofer" className="rounded-[26px] bg-surface px-4 pb-4 pt-4">
      <View className="flex-row items-center gap-3 pb-3">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-primary/15">
          <Text className="text-[18px] font-extrabold text-primary">{contact.initials}</Text>
        </View>
        <View className="min-w-0 flex-1">
          <Text testID="chofer-nombre" className="text-[18px] font-extrabold text-on-surface" numberOfLines={2}>{contact.name}</Text>
          {contact.plate ? <Text className="text-[13.5px] text-on-surface-variant" numberOfLines={1}>{`Unidad ${contact.plate}`}</Text> : null}
        </View>
      </View>
      {contact.phone ? (
        <View className={FACT_ROW}>
          <Text className="text-[14.5px] text-on-surface-variant">Celular</Text>
          <View className="min-w-0 flex-shrink flex-row items-center gap-2">
            <Text testID="chofer-celular" className="text-[15px] font-bold text-on-surface" style={{ fontFamily: MONO_FONT }} numberOfLines={1}>{contact.phone}</Text>
            <CopyPhone phone={contact.phone} />
          </View>
        </View>
      ) : null}
      {contact.license ? (
        <View className={FACT_ROW}>
          <Text className="text-[14.5px] text-on-surface-variant">Licencia</Text>
          <Text testID="chofer-licencia" className="min-w-0 flex-shrink text-right text-[15px] font-bold text-on-surface" style={{ fontFamily: MONO_FONT }}>{contact.license}</Text>
        </View>
      ) : null}
      {contact.callUrl ? <ContactButtons contact={contact} /> : <NoPhone portalUrl={portalUrl} />}
    </View>
  );
}
