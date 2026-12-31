/** The Assistant: questions about the office by typing or talking, always with the words on screen. An administrator can also have it prepare changes, saved only after Approve. */
import { File } from 'expo-file-system';
import { useFocusEffect } from 'expo-router';
import { ArrowUp, AudioLines, ChevronRight, FileText, Plus, RotateCcw, Square, SquarePen, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller';
import { action } from '@/src/api/live';
import { Button, IconButton, Input, T } from '@/src/components/ui';
import { openPhoneSettings, useVoice } from '@/src/live/voice';
import { useGoTo, useOpenRow } from '@/src/platform/open';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import { Changes } from './Changes';
import { useAssistant, type AskFile, type Exchange } from './AssistantProvider';

const EXAMPLES = ['m.ask.ex1', 'm.ask.ex2', 'm.ask.ex3', 'm.ask.ex4'];
const ROUND = 42;
/** Files whose words the phone can read itself. */
const READABLE = /\.(txt|csv|tsv|md|json)$/i;
const FILE_BYTES = 2_000_000;
const FILE_CHARS = 20_000;

const voiceToken = async (stream: 'listen' | 'speak') => (await action<{ token: string }>('start_assistant_voice', { stream })).token;

function RoundButton({ label, solid, onPress, children }: { label: string; solid?: boolean; onPress: () => void; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => ({ width: ROUND, height: ROUND, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', ...(solid ? c.depth.main : c.depth.pill), transform: pressed ? [{ translateY: 1 }, { scale: 0.97 }] : [] })}
    >
      {children}
    </Pressable>
  );
}

function Mine({ text, faint }: { text: string; faint?: boolean }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  return (
    <View accessible accessibilityLabel={`${t('m.ask.you')}: ${text}`} style={{ alignSelf: rtl.alignEnd, maxWidth: '88%', opacity: faint ? 0.6 : 1, ...c.depth.row, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 }}>
      <T>{text}</T>
    </View>
  );
}

function Entry({ entry, onRetry }: { entry: Exchange; onRetry: () => void }) {
  const { t } = useTranslation();
  const { c, mirror, rtl } = useTheme();
  const openRow = useOpenRow();
  const { mark } = useAssistant();
  return (
    <View style={{ gap: 12 }}>
      <Mine text={entry.question} />
      {entry.file ? (
        <View style={{ ...rtl.row, alignSelf: rtl.alignEnd, alignItems: 'center', gap: 5, maxWidth: '88%', marginTop: -6 }}>
          <FileText size={14} color={c.textMuted} />
          <T variant="small" muted numberOfLines={1} style={{ flexShrink: 1 }}>
            {entry.file.name}
          </T>
        </View>
      ) : null}
      {entry.answer !== undefined ? (entry.answer ? <T selectable>{entry.answer}</T> : null) : entry.error ? null : <T muted>{t('m.ask.thinking')}</T>}
      {entry.proposals?.length ? <Changes proposals={entry.proposals} state={entry.state ?? 'open'} onState={(state) => mark(entry.id, state)} /> : null}
      {entry.links?.map((link) => {
        const open = openRow(link);
        return open ? (
          <Pressable key={link.id} onPress={open} accessibilityRole="link" accessibilityLabel={link.label} style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, ...c.depth.row, opacity: pressed ? 0.7 : 1 })}>
            <T variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
              {link.label}
            </T>
            <ChevronRight size={17} color={c.textMuted} style={mirror} />
          </Pressable>
        ) : null;
      })}
      {entry.error ? (
        <View style={{ gap: 8 }}>
          <T muted accessibilityRole="alert">
            {entry.error}
          </T>
          <Button title={t('m.common.retry')} size="sm" variant="secondary" icon={<RotateCcw size={15} color={c.primary} />} onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

export function AssistantChat({ header, bottomInset }: { header: (right: React.ReactNode) => React.ReactNode; bottomInset: number }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const { entries, ask, clear } = useAssistant();
  const goTo = useGoTo();
  const voice = useVoice(voiceToken);
  const { phase, reason, caption, stop, interrupt, start, turn, answer } = voice;
  const typing = useKeyboardState((s) => s.isVisible);
  const [text, setText] = useState('');
  const [file, setFile] = useState<AskFile | undefined>();
  const [fileError, setFileError] = useState(false);
  const [consent, setConsent] = useState(false);
  const [footer, setFooter] = useState(80);
  const scroller = useRef<ScrollViewInstance>(null);

  const talking = phase !== 'off';
  const last = entries[entries.length - 1];
  const thinking = !!last && last.answer === undefined && !last.error;

  const send = async (words: string, spoken: boolean, with_ = file) => {
    if (!words.trim()) return;
    if (talking) interrupt();
    setText('');
    setFile(undefined);
    setFileError(false);
    // Said aloud while it is written, only while the conversation is on.
    const aloud = spoken ? answer(words) : null;
    const reply = await ask(words, spoken ? 'voice' : 'text', with_, aloud ? { hear: aloud.add, looking: () => aloud.fill(t('m.ask.checking')) } : undefined);
    if (reply?.words) aloud?.end(reply.words);
    if (reply?.go) goTo(reply.go);
  };
  // Spoken words become a question exactly as typed ones do.
  useEffect(() => {
    turn.current = { key: text.trim() ? '' : 'assistant', taskId: '', receive: (words) => void send(words, true), pause: () => undefined };
  });
  // Leaving the page always turns the microphone off; the conversation stays.
  useFocusEffect(
    useCallback(
      () => () => {
        stop();
        setConsent(false);
      },
      [stop],
    ),
  );
  useEffect(() => {
    if (entries.length) scroller.current?.scrollToEnd({ animated: true });
  }, [entries, caption, footer, typing]);

  const attach = async () => {
    setFileError(false);
    try {
      const { result: f } = await File.pickFileAsync({});
      if (!f) return;
      const words = f.size <= FILE_BYTES && READABLE.test(f.name) ? await f.text() : '';
      if (!words.trim() || words.includes('\0')) return setFileError(true);
      setFile({ name: f.name.slice(0, 200), text: words.slice(0, FILE_CHARS), cut: words.length > FILE_CHARS });
    } catch (e) {
      // Closing the phone's file list without choosing is not a failure.
      if (!/cancel/i.test(String(e))) setFileError(true);
    }
  };

  const notice = fileError ? t('m.ask.fileError') : !talking && !consent && reason !== 'off' && reason !== 'allowed' ? t(`m.ask.${reason}`) : '';
  const state = thinking && phase !== 'hearing' && phase !== 'speaking' ? t('m.ask.thinking') : t(`m.ask.${phase}`);
  const card = { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, ...c.depth.card };
  const voiceLabel = t(talking ? 'm.ask.endTalk' : 'm.ask.talk');

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }}>
      {header(
        entries.length ? (
          <IconButton
            label={t('m.ask.clear')}
            icon={<SquarePen size={21} color={c.text} />}
            onPress={() => {
              if (talking) interrupt();
              setFile(undefined);
              clear();
            }}
          />
        ) : null,
      )}
      <View style={{ flex: 1 }}>
        <ScrollView ref={scroller} contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: 10, paddingBottom: footer + 16, gap: 18 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          {entries.length ? null : (
            <View style={{ gap: 16 }}>
              <View style={{ gap: 4 }}>
                <T variant="title">{t('m.ask.greeting')}</T>
                <T muted>{t('m.ask.intro')}</T>
              </View>
              <View style={{ gap: 8 }}>
                {EXAMPLES.map((key) => (
                  <Pressable key={key} onPress={() => void send(t(key), talking)} accessibilityRole="button" style={({ pressed }) => ({ alignSelf: rtl.alignStart, minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 22, ...c.depth.row, opacity: pressed ? 0.7 : 1 })}>
                    <T>{t(key)}</T>
                  </Pressable>
                ))}
              </View>
              <T variant="small" muted>
                {t('m.ask.privacy')}
              </T>
            </View>
          )}
          {entries.map((e) => (
            <Entry key={e.id} entry={e} onRetry={() => void send(e.question, talking, e.file)} />
          ))}
          {caption ? <Mine text={caption} faint /> : null}
        </ScrollView>

        {/* Floats over the conversation: attach, the thin typing bar, and one round button that sends, or talks while the bar is empty. */}
        <View pointerEvents="box-none" onLayout={(e) => setFooter(Math.ceil(e.nativeEvent.layout.height))} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, gap: 8, paddingHorizontal: spacing.md, paddingBottom: (typing ? 0 : bottomInset) + 10 }}>
          {talking ? (
            <View style={{ ...rtl.row, alignSelf: 'center', alignItems: 'center', gap: 8, ...card, paddingVertical: 7 }}>
              <AudioLines size={16} color={c.primary} />
              <T variant="small" accessibilityLiveRegion="polite">
                {state}
              </T>
            </View>
          ) : null}
          {consent && !talking ? (
            <View style={{ ...card, gap: 10 }}>
              <T variant="small">{t('m.ask.consent')}</T>
              <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
                <Button
                  title={t('m.ask.startTalk')}
                  size="sm"
                  variant="raised"
                  onPress={() => {
                    setConsent(false);
                    start(entries.length ? '' : t('m.ask.greeting'));
                  }}
                />
                <Button title={t('m.ask.keepTyping')} size="sm" variant="ghost" onPress={() => setConsent(false)} />
              </View>
            </View>
          ) : null}
          {notice ? (
            <View style={{ ...card, gap: 10 }}>
              <T variant="small" accessibilityRole="alert">
                {notice}
              </T>
              {reason === 'denied' && !fileError ? <Button title={t('m.common.openSettings')} size="sm" variant="raised" onPress={openPhoneSettings} /> : null}
            </View>
          ) : null}
          {file ? (
            <View style={{ ...rtl.row, alignItems: 'center', gap: 8, ...card, paddingVertical: 4 }}>
              <FileText size={17} color={c.primary} />
              <T variant="small" numberOfLines={1} style={{ flex: 1 }}>
                {file.name}
              </T>
              <IconButton size={34} label={t('m.ask.removeFile')} icon={<X size={16} color={c.textMuted} />} onPress={() => setFile(undefined)} />
            </View>
          ) : null}
          <View style={{ ...rtl.row, alignItems: 'center', gap: 8 }}>
            <RoundButton label={t('m.ask.attach')} onPress={() => void attach()}>
              <Plus size={21} color={c.text} />
            </RoundButton>
            <Input
              value={text}
              onChangeText={setText}
              placeholder={t('m.ask.placeholder')}
              accessibilityLabel={t('m.ask.placeholder')}
              maxLength={1000}
              returnKeyType="send"
              submitBehavior="submit"
              onSubmitEditing={() => void send(text, talking)}
              containerStyle={{ flex: 1, minHeight: ROUND, ...(c.isDark ? { backgroundColor: '#1A1118' } : { backgroundColor: '#F6F6F8' }) }}
            />
            {text.trim() ? (
              <RoundButton solid label={t('m.ask.send')} onPress={() => void send(text, talking)}>
                <ArrowUp size={21} color="#FFFFFF" />
              </RoundButton>
            ) : (
              <RoundButton solid label={voiceLabel} onPress={() => (talking ? stop() : setConsent((x) => !x))}>
                {talking ? <Square size={17} color="#FFFFFF" fill="#FFFFFF" /> : <AudioLines size={21} color="#FFFFFF" />}
              </RoundButton>
            )}
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
