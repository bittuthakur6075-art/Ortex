import React from "react"
import { ScrollView, StyleSheet, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { changePassword, verifyPassword } from "@/lib/auth"
import { feedback } from "@/lib/feedback"
import { useAuth } from "@/store/AuthContext"
import { useTheme } from "@/store/ThemeContext"
import { gutter, spacing } from "@/theme/tokens"
import { textVariants } from "@/theme/typography"
import { Button, TextField, useToast } from "@/ui"

/**
 * Shown instead of the app while profiles.must_change_password is set (Admin
 * migration 0088): somebody else chose the password this person signed in with,
 * so they pick their own first. Mirror of the console's ChoosePassword.jsx.
 * Standalone (no navigator), like the login screen.
 */
const MIN_LENGTH = 8

export default function ChoosePasswordScreen() {
  const t = useTheme()
  const toast = useToast()
  const insets = useSafeAreaInsets()
  const { profile, session, refreshProfile, signOut } = useAuth()
  const email = profile?.email || session?.user?.email || ""

  const [current, setCurrent] = React.useState("")
  const [next, setNext] = React.useState("")
  const [confirm, setConfirm] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const submit = async () => {
    if (busy) return
    if (!current) return setError("Enter the password you were given")
    if (next.length < MIN_LENGTH)
      return setError(`Your new password must be at least ${MIN_LENGTH} characters`)
    if (next === current) return setError("Choose a different password from the one you were given")
    if (next !== confirm) return setError("The two new passwords do not match")
    setError(null)
    setBusy(true)
    try {
      const check = await verifyPassword(email, current)
      if ("error" in check) {
        feedback.error()
        setError("That is not the password you were given")
        return
      }
      const res = await changePassword(next)
      if ("error" in res) {
        feedback.error()
        setError(res.error)
        return
      }
      feedback.created()
      toast.show({ message: "Password set", tone: "success" })
      await refreshProfile()
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: t.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[textVariants.title, { color: t.text }]}>Choose your own password</Text>
      <Text style={[textVariants.body, styles.lead, { color: t.textSecondary }]}>
        The password you signed in with was set by someone else. Pick one only you know, then carry on.
      </Text>

      <TextField
        label="Password you were given"
        value={current}
        onChangeText={(v) => {
          setCurrent(v)
          setError(null)
        }}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
      />
      <TextField
        label="New password"
        value={next}
        onChangeText={(v) => {
          setNext(v)
          setError(null)
        }}
        placeholder="8 or more characters"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <TextField
        label="Confirm new password"
        value={confirm}
        onChangeText={(v) => {
          setConfirm(v)
          setError(null)
        }}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        error={error ?? undefined}
        onSubmitEditing={() => void submit()}
        returnKeyType="done"
      />

      <View style={styles.action}>
        <Button label="Set password" fullWidth loading={busy} onPress={() => void submit()} />
      </View>
      <View style={styles.action}>
        <Button label="Sign out" variant="ghost" fullWidth onPress={() => void signOut()} />
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter },
  lead: { marginTop: spacing.sm, marginBottom: spacing.lg },
  action: { marginTop: spacing.md },
})
