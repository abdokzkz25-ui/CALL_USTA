// Yol Asistanı — driver chat (agents spec §5.1). The driver talks or types,
// Usta Bot answers out loud and in the chat, asks at most 2 follow-ups, then
// shows a summary. Produces a DRAFT only: "Use this" fills the Home form; the
// driver still taps the normal REQUEST HELP button, which is the real confirm.
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, ScrollViewInstance, StyleSheet, Text, TextInput, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as Speech from 'expo-speech';
import { Button } from './ui';
import { Mic } from './Icon';
import { UstaBust, type BotExpr } from './UstaBust';
import { Rise } from './Motion';
import { colors, fonts, radii } from '../theme';
import { useI18n } from '../i18n';
import { promptOpenSettings } from '../lib/permissions';
import { isYes, postIntake, postTranscribe, reportDecision, speechLang, type IntakeDraft, type IntakeResponse } from '../lib/agentsClient';

const MAX_MS = 120_000;
type Phase = 'idle' | 'recording' | 'thinking' | 'summary';
type Msg = { from: 'bot' | 'me'; text: string };

export function IntakeAssistant({ onApply }: { onApply: (draft: IntakeDraft) => void }) {
  const { t, lang, isRTL } = useI18n();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [phase, setPhase] = useState<Phase>('idle');
  const [oops, setOops] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ from: 'bot', text: t('agent.greet') }]);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<IntakeDraft | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [micOk, setMicOk] = useState<boolean | null>(null);
  const startedAt = useRef(0);
  const firstText = useRef('');
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    AudioModule.requestRecordingPermissionsAsync().then((p) => setMicOk(p.granted), () => setMicOk(false));
    say(t('agent.greet'));
    return () => { Speech.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const say = (line: string) => {
    Speech.stop();
    setSpeaking(true);
    Speech.speak(line, { language: speechLang(lang), onDone: () => setSpeaking(false), onStopped: () => setSpeaking(false), onError: () => setSpeaking(false) });
  };
  const bot = (line: string, speak = true) => { setMsgs((m) => [...m, { from: 'bot', text: line }]); if (speak) say(line); };
  const me = (line: string) => setMsgs((m) => [...m, { from: 'me', text: line }]);
  const fail = (line: string) => { setOops(true); bot(line); setPhase(draft ? 'summary' : 'idle'); };

  const summaryLine = (d: IntakeDraft) =>
    d.category ? `${t(`category.${d.category}`)}${d.subcategory ? ` — ${t(`issue.${d.category}.${d.subcategory}`)}` : ''}` : d.descriptionOriginal;

  const handle = (r: IntakeResponse, saidByMe?: string) => {
    console.log('[agent] intake result', r.status, r.status === 'ok' ? r.transcript : r.reason);
    if (r.status !== 'ok') {
      return fail(r.reason === 'off_topic' || r.reason === 'refused' ? t('agent.offTopic') : t('agent.fallback'));
    }
    if (saidByMe === undefined) me(r.transcript.trim());
    setOops(false);
    setDraft(r.draft);
    setRunId(r.runId);
    if (r.draft.needs112) bot(t('agent.call112Note'));
    if (r.draft.followUpQuestions.length) {
      bot(r.draft.followUpQuestions.join(' '));
      setPhase('idle');
    } else {
      bot(t('agent.summarySpoken', { summary: summaryLine(r.draft) }));
      setPhase('summary');
    }
  };

  // One send path for voice and text: the first message starts a draft, later
  // ones are answers merged into it (server caps follow-ups at 2, then 0).
  const send = async (said: string | null, audioFd?: FormData) => {
    setPhase('thinking');
    if (!draft) {
      if (audioFd) return handle(await postIntake(audioFd));
      firstText.current = said!;
      return handle(await postIntake({ text: said!, language: lang }), said!);
    }
    let answer = said;
    if (audioFd) {
      answer = await postTranscribe(audioFd);
      if (!answer?.trim()) return fail(t('agent.tooShort'));
      me(answer.trim());
    }
    const r = await postIntake({ text: firstText.current || draft.descriptionOriginal, language: lang, previous: draft, answers: [answer!.trim()] });
    // A failed merge keeps the first draft rather than losing it.
    if (r.status === 'ok') handle(r, answer!); else { bot(t('agent.fallback')); setPhase('summary'); }
  };

  // Tap to start, tap to stop: a hold could be cut short by the sheet's
  // scroll or a finger slip, which looked like "it doesn't hear me".
  const toggleMic = async () => {
    if (phase === 'thinking') return;
    if (phase !== 'recording') {
      if (!micOk) {
        const p = await AudioModule.requestRecordingPermissionsAsync();
        setMicOk(p.granted);
        if (!p.granted) { promptOpenSettings(t); return; }
      }
      Speech.stop();
      try {
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
        await recorder.prepareToRecordAsync();
        recorder.record({ forDuration: MAX_MS / 1000 });
        startedAt.current = Date.now();
        console.log('[agent] recording started');
        setPhase('recording');
      } catch (e) {
        console.log('[agent] record start failed', String(e));
        fail(t('agent.fallback'));
      }
      return;
    }
    const durationSec = Math.round((Date.now() - startedAt.current) / 1000);
    try {
      await recorder.stop();
      // Back to playback mode so the bot's voice comes out of the speaker.
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    } catch (e) {
      console.log('[agent] record stop failed', String(e));
      return fail(t('agent.fallback'));
    }
    console.log('[agent] recording stopped', durationSec, 's', recorder.uri);
    if (!recorder.uri || durationSec < 1) return fail(t('agent.tooShort'));
    const fd = new FormData();
    fd.append('audio', { uri: recorder.uri, name: 'voice.m4a', type: 'audio/m4a' } as unknown as Blob);
    fd.append('language', lang);
    fd.append('durationSec', String(durationSec));
    send(null, fd);
  };

  const sendText = () => {
    const v = text.trim();
    if (!v || phase === 'thinking' || phase === 'recording') return;
    setText('');
    me(v);
    if (phase === 'summary' && draft && isYes(v)) return apply();
    send(v);
  };

  const apply = () => {
    if (!draft) return;
    Speech.stop();
    onApply(draft);
    if (runId) reportDecision(runId, 'confirmed');
  };
  const discard = () => {
    if (runId) reportDecision(runId, 'discarded');
    setDraft(null); setRunId(null); firstText.current = ''; setPhase('idle');
    bot(t('agent.greet'));
  };

  const align = { textAlign: isRTL ? 'right' : 'left' } as const;
  const expr: BotExpr = oops ? 'surprised'
    : phase === 'recording' ? 'listening'
    : phase === 'thinking' ? 'thinking'
    : phase === 'summary' ? (draft?.needs112 ? 'surprised' : 'happy')
    : 'neutral';

  return (
    <View style={s.wrap}>
      <View style={s.hero}>
        <UstaBust role="driver" expr={speaking && expr === 'neutral' ? 'happy' : expr} size={150} />
      </View>

      {/* Safety first: 112 before anything else (spec §5.1 step 6). */}
      {draft?.needs112 && (
        <Pressable style={s.sos} accessibilityRole="button" onPress={() => Linking.openURL('tel:112')}>
          <Text style={s.sosTitle}>{t('agent.call112')}</Text>
          <Text style={s.sosNote}>{t('agent.call112Note')}</Text>
        </Pressable>
      )}

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={s.chat} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
        {msgs.map((m, i) => (
          <Rise key={i} y={10}>
            <View style={[s.bubble, m.from === 'me' ? s.mine : s.theirs, m.from === 'me' ? (isRTL ? s.left : s.right) : (isRTL ? s.right : s.left)]}>
              <Text style={[s.body, m.from === 'me' && { color: '#fff' }, align]}>{m.text}</Text>
            </View>
          </Rise>
        ))}
        {phase === 'thinking' && <Text style={[s.muted, align]}>{t('agent.thinking')}</Text>}

        {phase === 'summary' && draft && (
          <Rise>
            <View style={s.card}>
              <Text style={[s.cardTitle, align]}>{summaryLine(draft)}</Text>
              <Text style={[s.body, align]}>{draft.descriptionOriginal}</Text>
              {draft.landmark && <Text style={[s.muted, align]}>{t('agent.landmark')}: {draft.landmark}</Text>}
              {draft.safetyFlags.length > 0 && (
                <View style={[s.chips, isRTL && s.rowRev]}>
                  {draft.safetyFlags.map((f) => <Text key={f} style={s.chip}>{t(`agent.flag.${f}`)}</Text>)}
                </View>
              )}
              <View style={[s.row, isRTL && s.rowRev]}>
                <View style={{ flex: 1 }}><Button label={t('agent.apply')} onPress={apply} block /></View>
                <Button label={t('agent.discard')} variant="ghost" onPress={discard} />
              </View>
            </View>
          </Rise>
        )}
      </ScrollView>

      <View style={s.bottom}>
        <View style={[s.row, isRTL && s.rowRev]}>
          <TextInput style={[s.input, align]} value={text} onChangeText={setText} placeholder={t('agent.typeHere')} placeholderTextColor={colors.muted} onSubmitEditing={sendText} returnKeyType="send" />
          <Button label={t('agent.send')} size="sm" variant="dark" onPress={sendText} disabled={!text.trim() || phase === 'thinking'} />
        </View>
        <Pressable
          onPress={toggleMic}
          disabled={phase === 'thinking'}
          accessibilityRole="button"
          accessibilityLabel={phase === 'recording' ? t('agent.tapToStop') : t('agent.tapToTalk')}
          style={[s.mic, phase === 'recording' && s.micOn, phase === 'thinking' && { opacity: 0.5 }, isRTL && s.rowRev]}
        >
          <Mic size={22} color="#fff" />
          <Text style={s.micText}>{phase === 'recording' ? t('agent.tapToStop') : t('agent.tapToTalk')}</Text>
        </Pressable>
        <Text style={[s.tiny, { textAlign: 'center' }]}>{t('agent.consent')}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, gap: 10 },
  hero: { alignItems: 'center' },
  chat: { gap: 8, paddingVertical: 4 },
  bubble: { maxWidth: '85%', borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14, borderWidth: 2, borderColor: colors.ink },
  theirs: { backgroundColor: '#fff' },
  mine: { backgroundColor: colors.ink },
  left: { alignSelf: 'flex-start' },
  right: { alignSelf: 'flex-end' },
  card: { backgroundColor: '#fff', borderWidth: 2, borderColor: colors.ink, borderRadius: 18, padding: 16, gap: 10, shadowColor: colors.ink, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 } },
  cardTitle: { fontFamily: fonts.displayBold, fontSize: 17, color: colors.ink },
  bottom: { gap: 10 },
  body: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  tiny: { fontFamily: fonts.body, fontSize: 11, color: colors.muted },
  mic: { height: 64, flexDirection: 'row', gap: 10, backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.ink, borderRadius: 18, alignItems: 'center', justifyContent: 'center', shadowColor: colors.ink, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 } },
  micOn: { backgroundColor: '#a83f15' },
  micText: { fontFamily: fonts.bodyBold, color: '#fff', fontSize: 17 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowRev: { flexDirection: 'row-reverse' },
  input: { flex: 1, borderColor: colors.line, borderWidth: 1, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 10, fontFamily: fonts.body, color: colors.ink, backgroundColor: '#fff' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: colors.danger, color: '#fff', fontFamily: fonts.bodySemi, fontSize: 12, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  sos: { backgroundColor: colors.danger, borderRadius: radii.md, padding: 14 },
  sosTitle: { fontFamily: fonts.display, color: '#fff', fontSize: 20 },
  sosNote: { fontFamily: fonts.bodySemi, color: '#fff', fontSize: 13 },
});
