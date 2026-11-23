// Yol Asistanı — driver voice/text intake (agents spec §5.1). Produces a
// DRAFT only: "Use this" fills the Home form; the driver still taps the
// normal REQUEST HELP button, which is the real confirm.
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { Button } from './ui';
import { AgentBadge, Mic } from './Icon';
import { notify } from './Toast';
import { colors, fonts, radii } from '../theme';
import { useI18n } from '../i18n';
import { postIntake, reportDecision, type IntakeDraft, type IntakeResponse } from '../lib/agentsClient';

const MAX_MS = 120_000;
// ponytail: consent shown once per app session; persist with AsyncStorage before real users.
let consentSeen = false;

type Phase = 'idle' | 'recording' | 'thinking' | 'followups' | 'summary';

export function IntakeAssistant({ onApply }: { onApply: (draft: IntakeDraft) => void }) {
  const { t, lang, isRTL } = useI18n();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recState = useAudioRecorderState(recorder);
  const [phase, setPhase] = useState<Phase>('idle');
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [draft, setDraft] = useState<IntakeDraft | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [showConsent, setShowConsent] = useState(!consentSeen);
  const [micOk, setMicOk] = useState<boolean | null>(null);
  // Set on press-out; checked after startRec's awaits so a quick tap can't
  // leave the mic running (review I-1).
  const releasedRef = useRef(false);
  const durRef = useRef(0);
  if (recState.isRecording) durRef.current = recState.durationMillis;

  // Ask once when the card appears, not inside press-in: the OS dialog would
  // steal the touch and the press-out would never come.
  useEffect(() => {
    AudioModule.requestRecordingPermissionsAsync().then((p) => setMicOk(p.granted), () => setMicOk(false));
  }, []);

  const failed = () => { notify(t('agent.fallback')); setPhase('idle'); };

  const handle = (r: IntakeResponse) => {
    if (r.status !== 'ok') {
      notify(r.reason === 'off_topic' || r.reason === 'refused' ? t('agent.offTopic') : t('agent.fallback'));
      setPhase('idle');
      return;
    }
    setDraft(r.draft);
    setRunId(r.runId);
    setPhase(r.draft.followUpQuestions.length ? 'followups' : 'summary');
  };

  const startRec = async () => {
    consentSeen = true;
    setShowConsent(false);
    if (!micOk) { notify(t('agent.micDenied')); return; }
    releasedRef.current = false;
    durRef.current = 0;
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_MS / 1000 });
      if (releasedRef.current) { await recorder.stop(); setPhase('idle'); return; }
      setPhase('recording');
    } catch {
      failed();
    }
  };

  const stopRec = async () => {
    releasedRef.current = true;
    if (phase !== 'recording') return;
    const durationSec = Math.round(durRef.current / 1000);
    try {
      if (recorder.isRecording) await recorder.stop();
    } catch {
      return failed();
    }
    if (!recorder.uri || durationSec < 1) { setPhase('idle'); return; }
    setPhase('thinking');
    const fd = new FormData();
    // React Native's FormData file shape.
    fd.append('audio', { uri: recorder.uri, name: 'voice.m4a', type: 'audio/m4a' } as unknown as Blob);
    fd.append('language', lang);
    fd.append('durationSec', String(durationSec));
    handle(await postIntake(fd));
  };

  // The 120 s forDuration cap stops the recorder on its own: upload then too.
  useEffect(() => {
    if (phase === 'recording' && !recState.isRecording && durRef.current > 0) stopRec();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recState.isRecording]);

  const sendText = async () => {
    if (!text.trim()) return;
    setPhase('thinking');
    handle(await postIntake({ text: text.trim(), language: lang }));
  };

  const sendAnswer = async () => {
    if (!draft || !answer.trim()) { setPhase('summary'); return; }
    setPhase('thinking');
    const r = await postIntake({ text: text || draft.descriptionOriginal, language: lang, previous: draft, answers: [answer.trim()] });
    // A failed merge keeps the first draft rather than losing it.
    if (r.status === 'ok') handle(r); else { notify(t('agent.fallback')); setPhase('summary'); }
  };

  const apply = () => {
    if (!draft) return;
    onApply(draft);
    if (runId) reportDecision(runId, 'confirmed');
    reset();
  };
  const discard = () => {
    if (runId) reportDecision(runId, 'discarded');
    reset();
  };
  const reset = () => { setPhase('idle'); setDraft(null); setRunId(null); setText(''); setAnswer(''); };

  const align = { textAlign: isRTL ? 'right' : 'left' } as const;

  return (
    <View style={s.card}>
      <View style={[s.head, isRTL && s.rowRev]}>
        <AgentBadge size={34} />
        <View style={{ flex: 1 }}>
          <Text style={[s.title, align]}>{t('agent.title')}</Text>
          <Text style={[s.muted, align]}>{t('agent.hint')}</Text>
        </View>
      </View>
      {showConsent && <Text style={[s.tiny, align]}>{t('agent.consent')}</Text>}

      {/* Safety first: 112 before anything else (spec §5.1 step 6). */}
      {draft?.needs112 && (
        <Pressable style={s.sos} accessibilityRole="button" onPress={() => Linking.openURL('tel:112')}>
          <Text style={s.sosTitle}>{t('agent.call112')}</Text>
          <Text style={s.sosNote}>{t('agent.call112Note')}</Text>
        </Pressable>
      )}

      {(phase === 'idle' || phase === 'recording') && (
        <>
          <Pressable
            onPressIn={startRec}
            onPressOut={stopRec}
            accessibilityRole="button"
            accessibilityLabel={t('agent.hold')}
            style={[s.mic, phase === 'recording' && s.micOn]}
          >
            <View style={[s.head, isRTL && s.rowRev]}>
              <Mic size={20} color="#fff" />
              <Text style={s.micText}>{phase === 'recording' ? `${t('agent.recording')} ${Math.round(recState.durationMillis / 1000)}s` : t('agent.hold')}</Text>
            </View>
          </Pressable>
          {phase === 'idle' && (
            <View style={[s.row, isRTL && s.rowRev]}>
              <TextInput style={[s.input, align]} value={text} onChangeText={setText} placeholder={t('agent.typeHere')} placeholderTextColor={colors.line} multiline />
              <Button label={t('agent.send')} size="sm" variant="dark" onPress={sendText} disabled={!text.trim()} />
            </View>
          )}
        </>
      )}

      {phase === 'thinking' && <Button label={t('agent.thinking')} loading block />}

      {phase === 'followups' && draft && (
        <View style={s.gap}>
          <Text style={[s.label, align]}>{t('agent.followUps')}</Text>
          {draft.followUpQuestions.map((q) => <Text key={q} style={[s.body, align]}>• {q}</Text>)}
          <View style={[s.row, isRTL && s.rowRev]}>
            <TextInput style={[s.input, align]} value={answer} onChangeText={setAnswer} placeholder={t('agent.answerPlaceholder')} placeholderTextColor={colors.line} />
            <Button label={t('agent.send')} size="sm" variant="dark" onPress={sendAnswer} />
          </View>
        </View>
      )}

      {phase === 'summary' && draft && (
        <View style={s.gap}>
          <Text style={[s.label, align]}>{t('agent.summaryTitle')}</Text>
          {draft.category && (
            <Text style={[s.body, align]}>
              {t(`category.${draft.category}`)}{draft.subcategory ? ` — ${t(`issue.${draft.category}.${draft.subcategory}`)}` : ''}
            </Text>
          )}
          <Text style={[s.body, align]}>{draft.descriptionOriginal}</Text>
          {draft.landmark && <Text style={[s.muted, align]}>{t('agent.landmark')}: {draft.landmark}</Text>}
          {draft.safetyFlags.length > 0 && (
            <View style={[s.chips, isRTL && s.rowRev]}>
              {draft.safetyFlags.map((f) => <Text key={f} style={s.chip}>{t(`agent.flag.${f}`)}</Text>)}
            </View>
          )}
          <View style={[s.row, isRTL && s.rowRev]}>
            <Button label={t('agent.apply')} onPress={apply} />
            <Button label={t('agent.discard')} variant="ghost" onPress={discard} />
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.panel, borderColor: colors.panelLine, borderWidth: 1, borderRadius: radii.md, padding: 14, gap: 8 },
  title: { fontFamily: fonts.displayBold, fontSize: 16, color: colors.ink },
  label: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  tiny: { fontFamily: fonts.body, fontSize: 11, color: colors.muted },
  mic: { backgroundColor: colors.ink, borderRadius: radii.md, paddingVertical: 16, alignItems: 'center' },
  micOn: { backgroundColor: colors.accent },
  micText: { fontFamily: fonts.bodyBold, color: '#fff', fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowRev: { flexDirection: 'row-reverse' },
  input: { flex: 1, borderColor: colors.line, borderWidth: 1, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 8, fontFamily: fonts.body, color: colors.ink, backgroundColor: colors.paper },
  gap: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: colors.danger, color: '#fff', fontFamily: fonts.bodySemi, fontSize: 12, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  sos: { backgroundColor: colors.danger, borderRadius: radii.md, padding: 14 },
  sosTitle: { fontFamily: fonts.display, color: '#fff', fontSize: 20 },
  sosNote: { fontFamily: fonts.bodySemi, color: '#fff', fontSize: 13 },
});
