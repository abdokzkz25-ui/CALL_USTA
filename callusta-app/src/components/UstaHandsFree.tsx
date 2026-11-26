// Usta hands-free (decision 2026-11-23): when the usta is online and new jobs
// come in, Usta Bot opens, reads the jobs aloud, asks which one to check and
// listens for the answer ("iki", "geç"). It only OPENS a job's detail screen —
// claiming still needs the usta's own price + the "Bu işi alıyor musunuz?" confirm.
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as Speech from 'expo-speech';
import { UstaBust, type BotExpr } from './UstaBust';
import { Button } from './ui';
import { colors, fonts } from '../theme';
import { useI18n } from '../i18n';
import { pickFromSpeech, postTranscribe, speechLang } from '../lib/agentsClient';
import { promptOpenSettings } from '../lib/permissions';

const LISTEN_MS = 5000;
export type HfJob = { id: string; summary: string; detail: string; market: string };
type Phase = 'speaking' | 'listening' | 'thinking' | 'waiting' | 'done';

export function UstaHandsFree({ jobs, onOpenJob, onSkip }: { jobs: HfJob[]; onOpenJob: (id: string) => void; onSkip: () => void }) {
  const { t, lang, isRTL } = useI18n();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [phase, setPhase] = useState<Phase>('speaking');
  const [heard, setHeard] = useState('');
  const alive = useRef(true);
  const tries = useRef(0);
  const list = jobs.slice(0, 3);

  const say = (line: string, then?: () => void) => {
    Speech.stop();
    setPhase('speaking');
    Speech.speak(line, { language: speechLang(lang), onDone: () => { if (alive.current) then?.(); }, onError: () => { if (alive.current) setPhase('waiting'); } });
  };

  const choose = (n: number) => {
    const job = list[n - 1];
    if (!job) return;
    say(t('bot.hfOpening', { n }), () => onOpenJob(job.id));
    setPhase('done');
  };

  const listen = async () => {
    const p = await AudioModule.requestRecordingPermissionsAsync();
    if (!p.granted) { promptOpenSettings(t); setPhase('waiting'); return; }
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase('listening');
      await new Promise((r) => setTimeout(r, LISTEN_MS));
      await recorder.stop();
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    } catch (e) {
      console.log('[handsfree] record failed', String(e));
      if (alive.current) setPhase('waiting');
      return;
    }
    console.log('[handsfree] recorded', recorder.uri);
    if (!alive.current || !recorder.uri) return;
    setPhase('thinking');
    const fd = new FormData();
    fd.append('audio', { uri: recorder.uri, name: 'reply.m4a', type: 'audio/m4a' } as unknown as Blob);
    fd.append('language', lang);
    fd.append('durationSec', String(LISTEN_MS / 1000));
    const said = (await postTranscribe(fd)) ?? '';
    console.log('[handsfree] heard', JSON.stringify(said));
    if (!alive.current) return;
    setHeard(said.trim());
    const pick = pickFromSpeech(said, list.length);
    if (pick === 'skip') { say(t('bot.hfSkip'), onSkip); setPhase('done'); return; }
    if (typeof pick === 'number') return choose(pick);
    // One retry, then wait for a tap.
    if (tries.current++ < 1) say(t('bot.hfRetry'), listen);
    else say(t('bot.hfRetry'), () => setPhase('waiting'));
  };

  const start = () => {
    tries.current = 0;
    setHeard('');
    if (!list.length) { say(t('bot.hfNoJobs'), () => setPhase('waiting')); return; }
    const script = [
      t('bot.hfIntro', { n: list.length }),
      ...list.map((j, i) => `${i + 1}. ${j.summary}. ${j.detail} ${j.market}`),
      t('bot.hfAsk'),
    ].join(' ');
    say(script, listen);
  };

  useEffect(() => {
    alive.current = true;
    start();
    return () => {
      alive.current = false;
      Speech.stop();
      if (recorder.isRecording) recorder.stop().catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const expr: BotExpr = phase === 'listening' ? 'listening' : phase === 'thinking' ? 'thinking' : phase === 'done' ? 'happy' : list.length ? 'searching' : 'neutral';
  const status = phase === 'listening' ? t('bot.hfListening') : phase === 'thinking' ? t('agent.thinking') : phase === 'speaking' ? t('bot.hfAsk') : '';
  const align = { textAlign: isRTL ? 'right' : 'left' } as const;

  return (
    <View style={{ flex: 1, gap: 12 }}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <UstaBust role="usta" size={170} expr={expr} />
        {!!status && <Text style={st.status} accessibilityLiveRegion="polite">{status}</Text>}
        {!!heard && <Text style={st.heard}>“{heard}”</Text>}
      </View>
      <ScrollView contentContainerStyle={{ gap: 10 }}>
        {list.map((j, i) => (
          <Pressable key={j.id} onPress={() => choose(i + 1)} accessibilityRole="button">
            <View style={[st.job, isRTL && { flexDirection: 'row-reverse' }]}>
              <Text style={st.num}>{i + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[st.title, align]}>{j.summary}</Text>
                {!!j.detail && <Text style={[st.detail, align]} numberOfLines={2}>{j.detail}</Text>}
                {!!j.market && <Text style={[st.market, align]}>{j.market}</Text>}
              </View>
            </View>
          </Pressable>
        ))}
        <Text style={[st.detail, { textAlign: 'center' }]}>{t('bot.quoteSoon')}</Text>
      </ScrollView>
      {phase === 'waiting' && <Button label={t('bot.hfStart')} onPress={start} block variant="dark" />}
    </View>
  );
}

const st = StyleSheet.create({
  status: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink, textAlign: 'center' },
  heard: { fontFamily: fonts.body, fontSize: 14, color: colors.muted, textAlign: 'center' },
  job: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderWidth: 2, borderColor: colors.ink, borderRadius: 18, padding: 12, shadowColor: colors.ink, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 } },
  num: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.ink, color: '#fff', textAlign: 'center', lineHeight: 40, fontFamily: fonts.displayBold, fontSize: 20, overflow: 'hidden' },
  title: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  market: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accentDark },
  detail: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});
