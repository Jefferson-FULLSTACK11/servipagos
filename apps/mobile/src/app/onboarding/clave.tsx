import { Check, Fingerprint, LockKeyhole, ShieldCheck, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Keypad, PinDots } from '../../components/Keypad';
import { goStep } from '../../components/onb';
import { BackBtn, Button, Card, IconTile, Row, Screen, T, Toggle } from '../../components/ui';
import { useFingerprintToggle } from '../../hooks/useFingerprint';
import { looksLikeDate, savePin, weakSequence } from '../../lib/pin';
import { setSettings, useSettings } from '../../store/settings';
import { c } from '../../theme';

function Rule({ ok, bad, label }: { ok: boolean; bad: boolean; label: string }) {
  const color = bad ? c.r700 : ok ? c.g700 : c.muted;
  const Icon = bad ? X : Check;
  return (
    <Row gap={6}>
      <Icon size={16} color={color} />
      <T v="s" w={600} color={color}>
        {label}
      </T>
    </Row>
  );
}

/** 7.10 Crea tu clave: 6 números (escritos dos veces) + huella. Solo se guarda el hash. */
export default function Clave() {
  const s = useSettings();
  const [first, setFirst] = useState('');
  const [pin, setPin] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // Arranca apagada: solo se enciende si la persona pasa el diálogo nativo de huella.
  const [finger, setFinger] = useState(false);
  const fp = useFingerprintToggle(finger, setFinger);
  const [lastBad, setLastBad] = useState<'seq' | 'date' | null>(null);

  const probe = confirming ? first : pin;
  const seqBad = (probe.length >= 4 && weakSequence(probe)) || (lastBad === 'seq' && pin.length === 0);
  const dateBad = (probe.length === 6 && looksLikeDate(probe)) || (lastBad === 'date' && pin.length === 0);

  function digit(d: string) {
    if (ready) return;
    setErr('');
    setLastBad(null);
    const next = (pin + d).slice(0, 6);
    setPin(next);
    if (next.length < 6) return;
    if (!confirming) {
      if (weakSequence(next)) {
        setErr('Muy fácil de adivinar: evita 1-2-3-4 y números repetidos.');
        setLastBad('seq');
        setPin('');
        return;
      }
      if (looksLikeDate(next)) {
        setErr('Parece una fecha: usa otros números.');
        setLastBad('date');
        setPin('');
        return;
      }
      setFirst(next);
      setPin('');
      setConfirming(true);
      return;
    }
    if (next !== first) {
      setErr('No coinciden. Créala otra vez.');
      setPin('');
      setFirst('');
      setConfirming(false);
      return;
    }
    setReady(true);
  }

  async function save() {
    setBusy(true);
    try {
      await savePin(first);
      await setSettings({ biometric: finger });
      goStep('belo');
    } catch {
      setErr('No pude guardar la clave. Intenta otra vez.');
      setBusy(false);
    }
  }

  const back = s.mode === 'google' ? 'google' : 'codigo';

  return (
    <Screen
      footer={
        <View style={{ padding: 20, paddingTop: 8 }}>
          <Button label="Guardar y seguir" disabled={!ready} loading={busy} onPress={() => void save()} />
        </View>
      }
    >
      <Row>
        <BackBtn onPress={() => goStep(back)} />
        <T v="s" color={c.muted}>
          Protege tu cuenta
        </T>
        <View style={{ width: 44 }} />
      </Row>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.g50, alignItems: 'center', justifyContent: 'center' }}>
          <ShieldCheck size={32} color={c.g700} />
        </View>
        <T v="l" center>
          {ready ? 'Clave lista' : confirming ? 'Escríbela otra vez' : 'Crea tu clave'}
        </T>
        <T color={c.muted} center>
          6 números para entrar y aprobar pagos
        </T>
      </View>
      <PinDots n={ready ? 6 : pin.length} error={!!err} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16 }}>
        <Rule ok={probe.length >= 4 && !seqBad} bad={seqBad} label="Sin 1-2-3-4" />
        <Rule ok={probe.length === 6 && !dateBad} bad={dateBad} label="Sin tu fecha" />
      </View>
      <T v="s" w={600} color={c.r700} center accessibilityLiveRegion="assertive" style={{ minHeight: 40 }}>
        {err}
      </T>
      {!ready ? <Keypad onDigit={digit} onDelete={() => setPin(pin.slice(0, -1))} /> : null}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconTile icon={Fingerprint} tone="g" />
        <View style={{ flex: 1 }}>
          <T w={700}>Activar huella</T>
          <T v="s" color={fp.note ? c.a800 : c.muted} accessibilityLiveRegion="polite">
            {fp.note || 'Entra y aprueba más rápido'}
          </T>
        </View>
        <Toggle label="Activar huella" value={finger} disabled={fp.busy} onChange={fp.toggle} />
      </Card>
      <Card kind="ok" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <LockKeyhole size={18} color={c.g700} />
        <T v="s">
          Pagos grandes: huella <T v="s" w={700}>+</T> clave
        </T>
      </Card>
    </Screen>
  );
}
