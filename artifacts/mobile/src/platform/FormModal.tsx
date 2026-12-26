import React from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, View } from 'react-native';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Button, Screen, T } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';

/** Waits for a closing sheet: iOS does not open a second screen while the first one is still leaving. */
export const afterSheet = (run: () => void) => setTimeout(run, 350);

/** A full-screen form: Save sits at the top, where the keyboard never covers it. Refusals show inside, because a toast stays behind it. */
export function FormModal({ visible, title, hint, error, saveLabel, saving, disabled, onSave, onClose, children }: { visible: boolean; title: string; hint?: string; error?: string | null; saveLabel?: string; saving: boolean; disabled?: boolean; onSave: () => void; onClose: () => void; children: React.ReactNode }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const close = () => {
    if (!saving) onClose();
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} backdropColor={c.bg} statusBarTranslucent navigationBarTranslucent>
      <Screen>
        <ScreenHeader title={title} onBack={close} right={<Button title={saveLabel ?? t('m.form.save')} size="sm" loading={saving} disabled={disabled} onPress={onSave} />} />
        <KeyboardAwareScrollViewCompat contentContainerStyle={{ padding: spacing.lg, gap: 18, paddingBottom: 60 }} bottomOffset={24} style={{ flex: 1 }}>
          {hint ? <T muted>{hint}</T> : null}
          {error ? (
            <View accessibilityRole="alert" style={{ padding: 12, borderRadius: radius.card, backgroundColor: c.dangerSoft }}>
              <T variant="small" color={c.danger}>
                {error}
              </T>
            </View>
          ) : null}
          {children}
        </KeyboardAwareScrollViewCompat>
      </Screen>
    </Modal>
  );
}
