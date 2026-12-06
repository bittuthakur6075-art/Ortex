import React from "react"
import { Linking, StyleSheet, Text, View } from "react-native"

import { LEGAL_DOCS } from "@/features/profile/legal"
import { email as sendEmail } from "@/lib/contact"
import type { StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { gutter, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import { AppScreen, Panel, Section, SectionRow } from "@/ui"

/**
 * The Privacy Policy and the Terms of Service, rendered from `legal.ts`: the
 * website's own copy, not a phone-sized retelling of it.
 *
 * One screen for both documents: they have the same shape (a date, a preamble,
 * numbered sections, a contact block), and only the constant read differs.
 *
 * Drawn in the app's panel language: the date and preamble open the page, each
 * numbered section is its own panel, and the contact block is tappable rows.
 * Section headings are printed as written (not through `titleCase`), because
 * the wording is the published terms and is mirrored word for word.
 */
export default function LegalScreen({ route, navigation }: StackScreenProps<"Legal">) {
  const t = useTheme()
  const doc = LEGAL_DOCS[route.params.doc]
  const { contact } = doc

  return (
    <AppScreen
      title={doc.title}
      back
      onBack={() => navigation.goBack()}
      inTabs={false}
      contentStyle={styles.content}
    >
      <Panel padded style={styles.headed}>
        <Text style={[textVariants.tileLabel, { color: t.textTertiary }]}>{doc.updated.toUpperCase()}</Text>
        <Text style={[textVariants.body, styles.intro, { color: t.text }]}>{doc.intro}</Text>
      </Panel>

      {doc.sections.map((section) => (
        <Panel key={section.title} padded style={styles.headed}>
          <Text style={[styles.heading, { color: t.text }]}>{section.title}</Text>
          <Text style={[textVariants.body, styles.body, { color: t.textSecondary }]}>{section.content}</Text>
        </Panel>
      ))}

      {/* The heading and note sit on the same white as the rows below, with no
          band between them: "contact our data team at:" leads straight into the
          address it introduces. */}
      <View style={[styles.contactHead, { backgroundColor: t.surface }]}>
        <Text style={[styles.heading, { color: t.text }]}>{contact.title}</Text>
        {!!contact.note && (
          <Text style={[textVariants.body, styles.body, { color: t.textSecondary }]}>{contact.note}</Text>
        )}
      </View>
      <Section>
        <SectionRow leadingIcon="company" title={contact.org} />
        <SectionRow
          leadingIcon="mail"
          // A node, not a string: a string title is title-cased, and an address must print as typed.
          title={<Text style={[textVariants.bodyStrong, { color: t.text }]}>{contact.email}</Text>}
          subtitle="Write to us"
          accessibilityLabel={`Email ${contact.email}`}
          onPress={() => void sendEmail(contact.email)}
        />
        {!!contact.address && (
          <SectionRow
            leadingIcon="address"
            title={<Text style={[textVariants.bodyStrong, { color: t.text }]}>{contact.address}</Text>}
            subtitle="Open in maps"
            accessibilityLabel={`Open ${contact.address} in maps`}
            onPress={() =>
              void Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(contact.address ?? "")}`)
            }
          />
        )}
      </Section>
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  // Panels are full bleed and pad themselves.
  content: { paddingBottom: spacing.xxl },
  // `Panel padded` pads its sides and foot only; these panels open with their
  // own heading, so they carry the head padding themselves.
  headed: { paddingTop: gutter },
  intro: { marginTop: spacing.sm },
  heading: { fontSize: 18, lineHeight: 24, fontFamily: font.semibold },
  body: { marginTop: spacing.sm },
  contactHead: { paddingHorizontal: gutter, paddingTop: gutter, paddingBottom: spacing.sm },
})
