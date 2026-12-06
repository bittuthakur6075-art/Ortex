import React from "react"
import { StatusBar, StyleSheet, View } from "react-native"

import { BRAND, ON_BRAND } from "@/features/auth/brandField"
import { spacing } from "@/theme/tokens"
import { OrtexWordmark, WORDMARK_RATIO } from "@/ui/OrtexLogo"
import ScreenLoader from "@/ui/ScreenLoader"

/**
 * What shows while the session is being checked: one flat brand field and the
 * ORTEX INDUSTRIES wordmark dead centre, nothing else.
 *
 * Not the NATIVE splash, which is the same flat blue field the OS draws before
 * any JS runs (`BRAND` must equal `splash_background` in colors.xml, or every
 * cold start flashes). This holds the gap between "the app has started" and "we
 * know whether you are signed in", so that interval never shows the sign-in
 * screen to someone who already is.
 *
 * The mark does not animate in: the eye has already locked onto the field, and
 * fading the one thing on it would only draw attention to the wait. The thin
 * loader under it holds back (ScreenLoader shows nothing for its first 400ms), so
 * a warm start is mark, then app, with no activity drawn at all.
 */

const WORDMARK_HEIGHT = 40

export default function SplashView({ message }: { message?: string }) {
  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={BRAND} />

      <View accessible accessibilityLabel={message ? `Ortex. ${message}` : "Ortex. Loading"}>
        <OrtexWordmark height={WORDMARK_HEIGHT} color={ON_BRAND} />

        {/* Exactly the wordmark's width, so mark and activity read as one lockup.
            Absolute, so a label appearing never nudges the wordmark off centre. */}
        <View style={styles.loader}>
          <ScreenLoader
            tone="brand"
            fill={false}
            immediate
            width={WORDMARK_HEIGHT * WORDMARK_RATIO}
            label={message}
          />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BRAND,
  },
  loader: {
    position: "absolute",
    top: WORDMARK_HEIGHT + spacing.xxl,
    left: -WORDMARK_HEIGHT * 2,
    right: -WORDMARK_HEIGHT * 2,
    alignItems: "center",
  },
})
