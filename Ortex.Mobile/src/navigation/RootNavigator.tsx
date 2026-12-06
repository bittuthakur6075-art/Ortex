import { DarkTheme, DefaultTheme, NavigationContainer } from "@react-navigation/native"
import { createNativeStackNavigator } from "@react-navigation/native-stack"
import React from "react"
import { Modal, View } from "react-native"

import AccountUnavailableView from "@/features/auth/AccountUnavailableView"
import ChoosePasswordScreen from "@/features/auth/ChoosePasswordScreen"
import LockScreen from "@/features/auth/LockScreen"
import SplashView from "@/features/auth/SplashView"
import LoginScreen from "@/features/auth/LoginScreen"
import { useAppLock } from "@/features/auth/useAppLock"
import ContactEditorScreen from "@/features/contacts/ContactEditorScreen"
import CustomerDetailScreen from "@/features/contacts/CustomerDetailScreen"
import EnquiryDetailScreen from "@/features/leads/EnquiryDetailScreen"
import VoiceCallDetailScreen from "@/features/leads/VoiceCallDetailScreen"
import ProductsScreen from "@/features/products/ProductsScreen"
import ProductDetailScreen from "@/features/products/ProductDetailScreen"
import CategoryDetailScreen from "@/features/products/CategoryDetailScreen"
import CategoryEditorScreen from "@/features/products/CategoryEditorScreen"
import WorkDetailScreen from "@/features/work/WorkDetailScreen"
import WorkEditorScreen from "@/features/work/WorkEditorScreen"
import ProductEditorScreen from "@/features/products/ProductEditorScreen"
import AccountDetailsScreen from "@/features/profile/AccountDetailsScreen"
import ChangePasswordScreen from "@/features/profile/ChangePasswordScreen"
import LoginSessionsScreen from "@/features/profile/LoginSessionsScreen"
import LegalScreen from "@/features/profile/LegalScreen"
import ProfileScreen from "@/features/profile/ProfileScreen"
import QuotationDefaultsScreen from "@/features/profile/QuotationDefaultsScreen"
import TeamScreen from "@/features/profile/TeamScreen"
import UserDetailScreen from "@/features/profile/UserDetailScreen"
import WhatsNewScreen from "@/features/profile/WhatsNewScreen"
import NotificationSettingsScreen from "@/features/notifications/NotificationSettingsScreen"
import NotificationsScreen from "@/features/notifications/NotificationsScreen"
import NotificationPrompt from "@/features/notifications/NotificationPrompt"
import { NotificationEngine } from "@/features/notifications/useNotificationEngine"
import GlobalSearchScreen from "@/features/search/GlobalSearchScreen"
import AnuScreen from "@/features/anu/AnuScreen"
import { ChatNotifier } from "@/features/chat/ChatNotifier"
import { PresenceTracker } from "@/features/chat/PresenceTracker"
import ChatScreen from "@/features/chat/ChatScreen"
import ChatThreadScreen from "@/features/chat/ChatThreadScreen"
import AttendanceApprovalsScreen from "@/features/attendance/AttendanceApprovalsScreen"
import TeamAttendanceScreen from "@/features/attendance/TeamAttendanceScreen"
import {
  AttendanceApprovalAlerts,
  AttendanceReminderPlanner,
} from "@/features/attendance/AttendanceBackground"
import AttendanceClockScreen from "@/features/attendance/AttendanceClockScreen"
import AttendanceCorrectionScreen from "@/features/attendance/AttendanceCorrectionScreen"
import AttendanceDayScreen from "@/features/attendance/AttendanceDayScreen"
import AttendanceHistoryScreen from "@/features/attendance/AttendanceHistoryScreen"
import AttendanceNoticeScreen from "@/features/attendance/AttendanceNoticeScreen"
import AttendanceScreen from "@/features/attendance/AttendanceScreen"
import LeaveApplyScreen from "@/features/leave/LeaveApplyScreen"
import LeaveLedgerScreen from "@/features/leave/LeaveLedgerScreen"
import LeaveRequestScreen from "@/features/leave/LeaveRequestScreen"
import LeaveScreen from "@/features/leave/LeaveScreen"
import PaymentNewScreen from "@/features/payments/PaymentNewScreen"
import PaymentsScreen from "@/features/payments/PaymentsScreen"
import PayScreen from "@/features/pay/PayScreen"
import PaySalaryScreen from "@/features/pay/PaySalaryScreen"
import PayslipAlerts from "@/features/pay/PayslipAlerts"
import PayslipScreen from "@/features/pay/PayslipScreen"
import InsightsScreen from "@/features/home/InsightsScreen"
import QuotationDetailScreen from "@/features/quotations/QuotationDetailScreen"
import QuotationEditorScreen from "@/features/quotations/QuotationEditorScreen"
import { flushPendingNavigation, navigationRef } from "@/navigation/navigationRef"
import { deferred } from "@/navigation/deferred"
import Tabs from "@/navigation/Tabs"
import { hasAnyTab } from "@/navigation/tabAccess"
import type { RootStackParamList } from "@/navigation/types"
import { useAuth } from "@/store/AuthContext"
import { useIsDark, useTheme } from "@/store/ThemeContext"

const Stack = createNativeStackNavigator<RootStackParamList>()

// Each page draws its header and skeleton while it slides in, and builds its
// real content once the slide ends (navigation/deferred.tsx). Made once, here,
// so a re-render of the navigator never remounts a screen. Search, Change
// Password and Notification Settings are light and keep their keyboard or
// switches live at once; the full-screen modals are not wrapped.
const Deferred = {
  Chat: deferred(ChatScreen, { kind: "list", title: "Chat" }),
  Catalogue: deferred(ProductsScreen, { kind: "list", title: "Catalogue" }),
  ChatThread: deferred(ChatThreadScreen, {}),
  QuotationEditor: deferred(QuotationEditorScreen, {
    title: (p) => (p?.id ? "Edit quotation" : "New quotation"),
  }),
  QuotationDetail: deferred(QuotationDetailScreen, { title: "Quotation Details" }),
  CustomerDetail: deferred(CustomerDetailScreen, {}),
  EnquiryDetail: deferred(EnquiryDetailScreen, { title: "Lead Details" }),
  VoiceCallDetail: deferred(VoiceCallDetailScreen, { title: "Lead Details" }),
  ContactEditor: deferred(ContactEditorScreen, {}),
  ProductDetail: deferred(ProductDetailScreen, { kind: "hero" }),
  ProductEditor: deferred(ProductEditorScreen, { title: (p) => (p?.id ? "Edit product" : "New product") }),
  CategoryDetail: deferred(CategoryDetailScreen, { kind: "banner" }),
  CategoryEditor: deferred(CategoryEditorScreen, {
    title: (p) => (p?.id ? "Edit category" : "New category"),
  }),
  WorkDetail: deferred(WorkDetailScreen, { kind: "hero" }),
  WorkEditor: deferred(WorkEditorScreen, { title: (p) => (p?.id ? "Edit work photo" : "Add work photo") }),
  Notifications: deferred(NotificationsScreen, { kind: "list", title: "Notifications" }),
  Insights: deferred(InsightsScreen, { title: "Insights" }),
  Profile: deferred(ProfileScreen, { title: "Profile" }),
  AccountDetails: deferred(AccountDetailsScreen, { title: "Account details" }),
  Team: deferred(TeamScreen, { kind: "list", title: "Team" }),
  UserDetail: deferred(UserDetailScreen, {}),
  LoginSessions: deferred(LoginSessionsScreen, { kind: "list", title: "Login sessions" }),
  QuotationDefaults: deferred(QuotationDefaultsScreen, { title: "Quotation defaults" }),
  Legal: deferred(LegalScreen, {}),
  WhatsNew: deferred(WhatsNewScreen, { title: "What's New" }),
  Attendance: deferred(AttendanceScreen, { title: "Attendance" }),
  AttendanceHistory: deferred(AttendanceHistoryScreen, { kind: "list", title: "History" }),
  AttendanceDay: deferred(AttendanceDayScreen, {}),
  AttendanceCorrection: deferred(AttendanceCorrectionScreen, { title: "Correction" }),
  AttendanceApprovals: deferred(AttendanceApprovalsScreen, { kind: "list", title: "Approvals" }),
  TeamAttendance: deferred(TeamAttendanceScreen, { kind: "list", title: "Team Attendance" }),
  Leave: deferred(LeaveScreen, { title: "Leave" }),
  LeaveApply: deferred(LeaveApplyScreen, { title: "Apply Leave" }),
  LeaveRequest: deferred(LeaveRequestScreen, { title: "Leave Request" }),
  LeaveLedger: deferred(LeaveLedgerScreen, { kind: "list" }),
  Pay: deferred(PayScreen, { title: "My Pay" }),
  Payslip: deferred(PayslipScreen, {}),
  PaySalary: deferred(PaySalaryScreen, { title: "My pay rate" }),
  Payments: deferred(PaymentsScreen, { kind: "list", title: "Payments" }),
  PaymentNew: deferred(PaymentNewScreen, { title: (p) => (p?.id ? "" : "Record payment") }),
}

export default function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const t = useTheme()
  const isDark = useIsDark()
  const { session, profile, profileError, ready, biometricEnabled, biometricReady } = useAuth()
  // Both readiness flags: the lock arms once, and arming it before the stored
  // preference has been read would arm it as "off" on every launch.
  const {
    locked,
    prompting,
    error: lockError,
    method: lockMethod,
    unlock,
  } = useAppLock(biometricEnabled && !!session, ready && biometricReady)

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme : DefaultTheme).colors,
      background: t.background,
      card: t.appBar,
      text: t.text,
      primary: t.primary,
      border: t.divider,
    },
  }

  // Hold the splash until BOTH the session and the fonts have resolved.
  // Rendering earlier flashes the login screen at an already-signed-in user, or
  // paints the whole app in the system face and then reflows it.
  if (!ready || !fontsReady) return <SplashView />

  if (!session) return <LoginScreen />

  // The lock is an OVERLAY on the mounted app, not a replacement for it: the
  // stack, scroll positions and a half-typed form survive a relock. A Modal is
  // its own window, so it also sits above any open sheet or dialog, takes every
  // touch, and its onRequestClose swallows the hardware back while locked.
  return (
    <>
      {renderApp()}
      <Modal visible={locked} animationType="none" statusBarTranslucent onRequestClose={() => {}}>
        <LockScreen
          prompting={prompting}
          error={lockError}
          method={lockMethod}
          onUnlock={() => void unlock()}
        />
      </Modal>
    </>
  )

  function renderApp() {
    // The session exists but the profile row has not arrived yet. Everything
    // downstream reads `profile.modules` to decide which tabs exist, so rendering
    // now would briefly show a tabless shell. If it FAILED to arrive and there is
    // no saved copy either, say so rather than spin forever.
    if (!profile) {
      return profileError ? (
        <AccountUnavailableView reason="offline" />
      ) : (
        <SplashView message="Loading your account" />
      )
    }
    // An Admin chose this person's password (0088): they pick their own first.
    if (profile.must_change_password) return <ChoosePasswordScreen />
    // A profile that reaches no tab at all would hand the tab navigator zero
    // screens, which React Navigation refuses with a throw, not a blank page.
    if (!hasAnyTab(profile)) return <AccountUnavailableView reason="no-modules" />

    return (
      // The page ground under the whole stack. The Android window behind it is the
      // brand blue (so a cold start never flashes), and during a push the two
      // pages part for a few frames; without this the blue shows in the gap.
      <View style={{ flex: 1, backgroundColor: t.background }}>
        <NavigationContainer theme={navTheme} ref={navigationRef} onReady={flushPendingNavigation}>
          {/* Renders nothing: it watches the same collections the screens do, posts
            what is new to the notification shade and turns a tap there back into a
            screen. Inside the container so it can navigate. */}
          <NotificationEngine />
          <NotificationPrompt />
          {/* Attendance's background work: clock-in and clock-out reminders, approval
            alerts. Also render nothing, and live only while someone is signed in. */}
          <AttendanceReminderPlanner />
          <AttendanceApprovalAlerts />
          <PayslipAlerts />
          {/* Team chat messages to the shade, the moment they arrive (renders nothing). */}
          <ChatNotifier />
          <PresenceTracker />
          <Stack.Navigator
            screenOptions={{
              headerShown: false,
              // One UI pushes with a parallax slide: the incoming page slides over
              // while the outgoing one drifts a quarter of the way behind it. On
              // Android the curve and timing live in res/anim/rns_ios_from_right_*
              // (420ms open on a long deceleration, 360ms close), which override the
              // library's 200ms defaults; this duration is iOS's, kept to match.
              animation: "ios_from_right",
              animationDuration: 420,
              gestureEnabled: true,
              contentStyle: { backgroundColor: t.background },
            }}
          >
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen name="Chat" component={Deferred.Chat} />
            <Stack.Screen name="Catalogue" component={Deferred.Catalogue} />
            <Stack.Screen name="ChatThread" component={Deferred.ChatThread} />
            <Stack.Screen name="QuotationEditor" component={Deferred.QuotationEditor} />
            <Stack.Screen name="QuotationDetail" component={Deferred.QuotationDetail} />
            <Stack.Screen name="CustomerDetail" component={Deferred.CustomerDetail} />
            <Stack.Screen name="EnquiryDetail" component={Deferred.EnquiryDetail} />
            <Stack.Screen name="VoiceCallDetail" component={Deferred.VoiceCallDetail} />
            <Stack.Screen name="ContactEditor" component={Deferred.ContactEditor} />
            <Stack.Screen name="ProductDetail" component={Deferred.ProductDetail} />
            <Stack.Screen name="ProductEditor" component={Deferred.ProductEditor} />
            <Stack.Screen name="CategoryDetail" component={Deferred.CategoryDetail} />
            <Stack.Screen name="CategoryEditor" component={Deferred.CategoryEditor} />
            <Stack.Screen name="WorkDetail" component={Deferred.WorkDetail} />
            <Stack.Screen name="WorkEditor" component={Deferred.WorkEditor} />
            <Stack.Screen name="Notifications" component={Deferred.Notifications} />
            <Stack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
            <Stack.Screen name="Search" component={GlobalSearchScreen} />
            {/* Anu takes the whole screen and rises from the bottom, like a call. */}
            <Stack.Screen
              name="Alisha"
              component={AnuScreen}
              options={{
                presentation: "fullScreenModal",
                animation: "slide_from_bottom",
                gestureEnabled: false,
              }}
            />
            <Stack.Screen name="Insights" component={Deferred.Insights} />
            <Stack.Screen name="Profile" component={Deferred.Profile} />
            {/* Pushed pages: anything with its own header, a list, a form or text you read down. Bottom sheets are only for short single-task pickers and confirmations (photo, edit one field, invite, reset password, company). */}
            <Stack.Screen name="AccountDetails" component={Deferred.AccountDetails} />
            {/* Team and a user's page are the exception: a searchable roster and a
              record with a timeline are places you work in, not errands, so they
              are full-screen pushes. */}
            <Stack.Screen name="Team" component={Deferred.Team} />
            <Stack.Screen name="UserDetail" component={Deferred.UserDetail} />
            <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
            <Stack.Screen name="LoginSessions" component={Deferred.LoginSessions} />
            {/* A full page, not a sheet: three long text fields and a keyboard need
              the whole screen. */}
            <Stack.Screen name="QuotationDefaults" component={Deferred.QuotationDefaults} />
            <Stack.Screen name="Legal" component={Deferred.Legal} />
            {/* A page you read down, several releases long: a push, not a sheet. */}
            <Stack.Screen name="WhatsNew" component={Deferred.WhatsNew} />
            {/* Attendance. Clocking in rises from the bottom and takes the whole
              screen (camera, then result), like Anu; the rest are pushes. */}
            <Stack.Screen name="Attendance" component={Deferred.Attendance} />
            <Stack.Screen name="AttendanceHistory" component={Deferred.AttendanceHistory} />
            <Stack.Screen name="AttendanceDay" component={Deferred.AttendanceDay} />
            <Stack.Screen name="AttendanceCorrection" component={Deferred.AttendanceCorrection} />
            <Stack.Screen name="AttendanceApprovals" component={Deferred.AttendanceApprovals} />
            <Stack.Screen name="TeamAttendance" component={Deferred.TeamAttendance} />
            {/* Leave: pages you work in, so pushes. */}
            <Stack.Screen name="Leave" component={Deferred.Leave} />
            <Stack.Screen name="LeaveApply" component={Deferred.LeaveApply} />
            <Stack.Screen name="LeaveRequest" component={Deferred.LeaveRequest} />
            <Stack.Screen name="LeaveLedger" component={Deferred.LeaveLedger} />
            {/* My pay: payslips, salary, advances. */}
            <Stack.Screen name="Pay" component={Deferred.Pay} />
            <Stack.Screen name="Payslip" component={Deferred.Payslip} />
            <Stack.Screen name="PaySalary" component={Deferred.PaySalary} />
            <Stack.Screen name="Payments" component={Deferred.Payments} />
            <Stack.Screen name="PaymentNew" component={Deferred.PaymentNew} />
            <Stack.Screen
              name="AttendanceNotice"
              component={AttendanceNoticeScreen}
              options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }}
            />
            <Stack.Screen
              name="AttendanceClock"
              component={AttendanceClockScreen}
              options={{
                presentation: "fullScreenModal",
                animation: "slide_from_bottom",
                gestureEnabled: false,
              }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </View>
    )
  }
}
