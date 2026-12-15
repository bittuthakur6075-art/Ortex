import { useState, useRef, useEffect, useCallback } from "react"
import { GoogleGenAI, Modality, StartSensitivity } from "@google/genai"
import { supabase, hasSupabase } from "../../../lib/supabaseClient"
import { INPUT_RATE, OUTPUT_RATE, floatTo16BitPCM, int16ToBase64, base64ToInt16, downsample } from "./audio"
import { VOICE_SYSTEM_INSTRUCTION, buildOpener } from "./prompt"
import { LIVE_TOOLS } from "./tools"
import { SPOKEN_FIELD, parseQuantity, validateLead, saveVoiceLead } from "./leads"
import { MAX_MEMORY_LINES, loadMemory, saveMemory } from "./memory"
import { newReference } from "../../../lib/leads"
import { newCallId, recordingPath, startCallRecording, uploadCallRecording } from "./recording"
import { catalogueBlock, classifyItem, findPastWork, loadCatalogue, lookupProduct, watchCatalogue } from "./catalogue"
import { TERMS } from "../../../constants/business"
import { ASSISTANT_NAME } from "./shared"
import { takeTurnstileToken } from "./turnstile"

/* ============================================================
   useLiveSession: the whole lifecycle of one voice call.

   Flow: ephemeral token (orty-live-token Edge Function) → Live WebSocket →
   stream mic as 16 kHz PCM, play Orty's 24 kHz PCM voice back.

   Audio contexts, the Live session, the mic stream, the recorder and the call
   timer are all torn down together in `stop`, so they live in one hook rather
   than being split across several. Drawing is NOT done here: the orb pulls a
   loudness value through `readLevel()` on its own animation frame.

   The page, not the model, owns the rules of a call. Every capture_lead is
   checked by validateLead (leads.js) and answered with what is still missing
   and what to do next; end_call with reason "completed" is refused once while
   the five details are missing or unconfirmed.

   A call ends in one of three ways, all through `finish()`: the visitor hangs
   up, Anu calls end_call, or the server closes the socket. Each leaves the
   panel open on a summary, and a call that produced a lead has its recording
   uploaded for the console (recording.js).
   ============================================================ */

// Stable since 2026-09-15 (it replaced the 3.1 Flash Live preview). It must be
// on the allow-list in liveLockFor (Admin supabase/functions/_shared/guard.ts),
// or the token opens the old model and the connection is refused. 3.8 rejects
// thinkingConfig, always has proactive audio on, and runs tools NON_BLOCKING
// unless told otherwise (tools.js sets BLOCKING).
const LIVE_MODEL = "gemini-3.8-live"
const MAX_CAPTION_CHUNKS = 80
// When the playback queue has run dry (a new reply, or network jitter), start
// the next chunk this far ahead so the ones behind it arrive in time instead of
// leaving an audible hole. Measured: one 37 ms hole per ~14 s without it.
// 80 ms was still too thin on a mobile or congested connection: chunks arrived
// a little late, the queue ran dry mid-sentence and her voice broke up. The
// lead now GROWS each time the queue runs dry in the middle of a reply (an
// underrun), up to PLAYBACK_LEAD_MAX, and stays grown for the rest of the call,
// because a jittery connection stays jittery. A few hundred ms of extra latency
// is inaudible; a voice that stutters every few words is not.
const PLAYBACK_LEAD = 0.12
const PLAYBACK_LEAD_STEP = 0.06
const PLAYBACK_LEAD_MAX = 0.36
// De-click ramp on every discontinuity in Anu's audio: the start of a chunk
// that follows silence, and the end of one that is cut short by an
// interruption. 12 ms is inaudible as a fade and long enough to kill the step.
const FADE = 0.012
// Mic capture block. At 16 kHz a 4096-sample buffer is 256 ms, so a quarter of
// a second of the customer's speech sat in the browser before it was sent, on
// top of the model's own end-of-speech wait: she answered late for no reason.
// 1024 samples is 64 ms, still comfortably above the main thread's jitter.
const MIC_BUFFER = 1024
// How long the customer has to be silent before the model treats the turn as
// finished. The default waits noticeably longer than a person would, but 450 ms
// was too eager: a customer pausing mid-sentence ("my number is 98765... 43210",
// "we need... around 500") was cut off, Anu started answering, the customer
// carried on, and that barge-in stopped her mid-word and made the model start
// its reply over, which is both the broken voice and the long gap. Tested
// against the live model (2026-09-14, noise / mid-sentence pause / quiet room):
// those cut-offs came from the HIGH start sensitivity, not from this value, so
// with LOW start sensitivity 500 ms cut nobody off and answered 150-540 ms
// sooner than 650 ms. Every millisecond here is dead air on EVERY turn.
const END_OF_SPEECH_SILENCE_MS = 500
// How much sustained speech it takes to count as the customer starting to talk
// (and so to interrupt Anu). Gemini Live defaults to HIGH start sensitivity,
// where a cough, a fan, a "haan" or the residue of her own voice from the
// laptop speakers stops her. LOW sensitivity plus a short prefix keeps real
// barge-ins working and ignores the rest.
const START_OF_SPEECH_PREFIX_MS = 200
// Served from public/ (see the file header there for why it is not a blob URL).
const MIC_WORKLET_URL = `${import.meta.env.BASE_URL}anu-mic-worklet.js`
// Gemini's voice peaks at about -0.3 dBFS; 0.9x leaves headroom so cheap
// speakers do not distort on loud syllables.
const OUTPUT_GAIN = 0.9
// How many times end_call may be refused for missing details before the page
// lets Anu hang up anyway. Once is enough to make her ask; refusing for ever
// would trap a customer who simply wants to go.
const MAX_END_REFUSALS = 1
// Marks that this browser session has already been offered a call.
// Set when the visitor closes her window: from then on, this browser session only
// gets the button. Without it she opens by herself on every fresh page load.
const AUTO_OPEN_KEY = "ortex_anu_dismissed"
// How long after the page loads Alisha opens on her own (once per browser session).
const AUTO_OPEN_MS = 8000
// The Live model never speaks on its own: if the customer goes quiet it waits
// for ever, and the line sits open in dead air until the server's time limit.
// After this long with nobody talking the page nudges her (a hidden turn) to
// ask once more; after a second silence, to close politely; after a third,
// the page hangs up itself.
const IDLE_NUDGE_MS = 18000
const IDLE_NUDGES = [
  "(The customer has said nothing for a while. Do not repeat your last question word for word: ask once more, in shorter and simpler words, in the language of the call, whether they can hear you and what they need.)",
  "(Still no reply from the customer. In one or two warm sentences: if you have their WhatsApp number, say the team will follow up there; otherwise say they can call again from the website any time. Then say goodbye and call end_call with reason customer_busy.)",
]
// Anu asked to end the call but her goodbye never finished arriving: hang up
// anyway after this long, so a lost turnComplete cannot hold the line open.
const END_GRACE_MS = 10000
// A call auto-opened before the visitor touched the page has its sound held by
// the browser. Nothing from the mic is sent while it is (they have not heard
// the "this call is recorded" opener), and after this long the call closes
// quietly back to the launcher.
const BLOCKED_CLOSE_SEC = 20
// How long the browser's microphone prompt may sit unanswered before the call
// gives up, and after how long the panel says what it is waiting for.
const MIC_WAIT_MS = 45000
const MIC_HINT_MS = 4000
// Token, catalogue and the Live socket each get this long; past it the call
// fails rather than showing "Connecting" for ever.
const CONNECT_TIMEOUT_MS = 20000
// One more try for a recording the bucket refused (its lead row was not in yet).
const RECORDING_RETRY_MS = 2000
const DEFAULT_ERROR_TITLE = "We couldn't connect your call"
const SAY_IT_IN_THEIR_LANGUAGE = "Say it in the language the customer last spoke: English if they spoke English, Hindi or Hinglish if they spoke that."

// Rejects after `ms`. A result that arrives later is handed to `onLate` to
// clean up (a mic stream to stop, a socket to close), since nobody awaits it.
function withTimeout(promise, ms, message, onLate) {
  return new Promise((resolve, reject) => {
    let late = false
    const t = window.setTimeout(() => {
      late = true
      reject(Object.assign(new Error(message), { visitorMessage: message }))
    }, ms)
    promise.then(
      (v) => { if (late) onLate?.(v); else { window.clearTimeout(t); resolve(v) } },
      (e) => { if (!late) { window.clearTimeout(t); reject(e) } },
    )
  })
}

const spoken = (keys) => keys.map((k) => SPOKEN_FIELD[k]).join(", ")
// The five details as one comparable value, to tell whether a re-save changed
// anything the customer already confirmed.
const confirmedPart = (d) => JSON.stringify([d.name, d.phone, d.city, d.timeline, (d.items || []).map((i) => [i.product, i.quantity])])

// What Anu should do after a successful save, from the page's own check.
function nextStep(check, confirmed) {
  const checks = check.problems.length ? `First check with the customer: ${check.problems.join("; ")}. ` : ""
  if (check.missing.length) {
    const first = check.missing[0]
    // Name the product rather than the field. "Ask for the products with a
    // quantity for each" is how a form talks; the customer has already said
    // what they want, and only the number is missing.
    const noQty = first === "items" ? (check.items || []).find((i) => !i.quantity || parseQuantity(i.quantity) === null) : null
    const ask = noQty
      ? `Ask how many ${noQty.product} they need, and take the answer as a number.`
      : first === "items"
        ? "Ask which product they are looking for, then how many they need."
        : `Ask for the ${SPOKEN_FIELD[first]} next, naturally, one question at a time.`
    return `${checks}Saved. Still needed: ${spoken(check.missing)}. ${ask}`
  }
  if (!confirmed) {
    return `${checks}All five details are captured. Read back the complete summary now: name, WhatsApp number in two groups of five digits, every product with its quantity, timeline and delivery city. Ask the customer to confirm. When they confirm, call capture_lead again with the same details and confirmed=true.`
  }
  return `Confirmed and saved. Tell the customer the team will send the free mockup and quotation on WhatsApp, usually within ${TERMS.quoteTurnaround}. Then ASK whether they need anything else and WAIT for their answer. If they raise anything, handle it and ask again. Only when they have nothing further, say a short warm goodbye and call end_call with reason completed.`
}

// Why end_call should be refused, or null when the call may end. Leaving early
// ("busy", "declined", "not relevant") cannot be checked, but a hang-up before the
// customer has said anything real is almost always the model giving up too soon:
// it is sent back once to ask.
const MIN_HEARD_WORDS = 6
function endBlocker(reason, details, heardWords = MIN_HEARD_WORDS) {
  if (reason !== "completed") {
    if (!details && heardWords < MIN_HEARD_WORDS && reason !== "support_request") {
      return "Do not end yet: the customer has barely said anything. Ask once, warmly and in simpler words, what they are looking for, and end the call only if they say again that they are busy or not interested."
    }
    return null
  }
  if (!details) {
    return "Do not end yet: the customer's name and WhatsApp number are not saved. Ask for them, explaining that the team sends the free mockup and quotation on WhatsApp. If the customer does not want to share, call end_call with reason customer_declined."
  }
  if (!details.complete) {
    return `Do not end yet. Still needed: ${spoken(details.missing)}. Ask for these first. If the customer has to leave, call end_call with reason customer_busy.`
  }
  if (!details.confirmed) {
    return "Do not end yet. Read back the complete summary, get the customer's confirmation, save it with confirmed=true, then end the call."
  }
  return null
}

// What a visitor sees when the call cannot start. Setup instructions are only
// useful to a developer; a customer gets a plain sentence.
function friendlyError(err) {
  // The token function's own sentence, e.g. its "busy" reply to a 429.
  if (err?.visitorMessage) return err.visitorMessage
  const name = err?.name || ""
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone access is blocked. Please allow microphone access from your browser's address bar and try again."
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "We could not find a microphone. Please connect one and try again."
  }
  return `We could not connect to ${ASSISTANT_NAME}. Please check your internet connection and try again.`
}

export function useLiveSession() {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState("idle") // idle | connecting | live | error
  const [speaking, setSpeaking] = useState(false)
  // True while the browser's autoplay policy holds Anu's audio suspended.
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [errorTitle, setErrorTitle] = useState(DEFAULT_ERROR_TITLE)
  // The browser's microphone prompt has been waiting a few seconds.
  const [micWait, setMicWait] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [showLauncher, setShowLauncher] = useState(false)
  const [minimized, setMinimized] = useState(false)
  // Live caption of whoever spoke last: { id, who: "anu" | "you", chunks: [] }
  const [caption, setCaption] = useState(null)
  // What this call has captured so far, as validated by the page:
  // { name, phone, city, timeline, items, missing, complete, confirmed }
  const [lead, setLead] = useState(null)
  // Summary of the call that just finished: { seconds, lead }
  const [ended, setEnded] = useState(null)
  const autoOpenRef = useRef(false)

  const sessionRef = useRef(null)
  const busyRef = useRef(false)
  // Bumped by stop(): a start() still awaiting the mic or the token belongs to
  // an abandoned call and must not hold busyRef, or the next tap on the
  // launcher did nothing and the panel sat on "listening" with no call.
  const startGenRef = useRef(0)
  // The first lead row this call saved: the recording upload waits for it.
  const firstSaveRef = useRef(null)
  // The conversation's one enquiry row: { reference, callId, phone }. Minted at
  // the first save and kept in memory, so every later save, and a call resumed
  // in this tab, updates that row instead of adding a duplicate lead.
  const voiceRowRef = useRef(null)
  // Saves run one after another, so an earlier, less complete capture can never
  // land after a later one.
  const saveChainRef = useRef(Promise.resolve())
  // Seconds the live call has spent with its sound held by the browser.
  const blockedSecsRef = useRef(0)
  const inCtxRef = useRef(null)
  const outCtxRef = useRef(null)
  const streamRef = useRef(null)
  const procRef = useRef(null)
  const inAnalyserRef = useRef(null)
  const outAnalyserRef = useRef(null)
  const levelBufRef = useRef(null)
  const sourcesRef = useRef([])
  const nextTimeRef = useRef(0)
  // Current playback lead (seconds), grown on underruns; see PLAYBACK_LEAD.
  const playLeadRef = useRef(PLAYBACK_LEAD)
  // True from Anu's first audio chunk of a reply until turnComplete/interrupted,
  // so an empty queue in between is known to be an underrun, not the end.
  const replyingRef = useRef(false)
  // Dev latency probe: when the customer was last heard, and whether a tool
  // call sat between that and her reply.
  const heardAtRef = useRef(0)
  const toolSinceHeardRef = useRef(false)
  const timerRef = useRef(0)
  const secondsRef = useRef(0)
  const endWantedRef = useRef(false)
  const endRefusalsRef = useRef(0)
  // Her greeting, held back while the browser keeps the sound off (a call opened
  // by the timer has no click behind it). Sent the moment sound comes on, so the
  // visitor hears her start from the first word, not the middle or nothing.
  const openerWaitRef = useRef(null)
  // Words the customer has actually said this call, for the early-exit check.
  const heardWordsRef = useRef(0)
  // The server sent goAway: the socket closing after it is the call ending.
  const goAwayRef = useRef(false)
  const callLeadRef = useRef(null)
  // What an earlier call in this tab captured (memory), so a resumed call's
  // first partial capture_lead merges over it instead of failing on a missing
  // name and number she already knows.
  const priorLeadRef = useRef(null)
  // Silence watch: when anyone last spoke (or a tool ran), and how many nudges
  // the current silence has had.
  const lastActivityRef = useRef(0)
  const idleNudgesRef = useRef(0)
  const turnDoneRef = useRef(true)
  const callIdRef = useRef(null)
  const catalogueRef = useRef(null)
  const unwatchCatalogueRef = useRef(null)
  const recorderRef = useRef(null)
  const recPathRef = useRef(null)
  const dropGestureRef = useRef(null)

  // Conversation memory: rolling transcript lines + latest captured lead.
  const convoRef = useRef([])
  const inBufRef = useRef("")
  const outBufRef = useRef("")
  const leadRef = useRef(null)

  const persistMemory = useCallback(() => {
    try {
      const lines = convoRef.current.slice(-MAX_MEMORY_LINES)
      if (!lines.length && !leadRef.current) return
      saveMemory({ v: 1, savedAt: Date.now(), lead: leadRef.current, lines, row: voiceRowRef.current })
    } catch { /* memory is best-effort */ }
  }, [])

  // Close out a turn: fold the buffered user + Anu transcripts into the rolling
  // log (kept bounded) and persist. Called on every turnComplete.
  const flushTranscript = useCallback(() => {
    const u = inBufRef.current.trim()
    const a = outBufRef.current.trim()
    inBufRef.current = ""
    outBufRef.current = ""
    if (u) convoRef.current.push(`Customer: ${u}`)
    if (a) convoRef.current.push(`Alisha: ${a}`)
    if (u || a) {
      convoRef.current = convoRef.current.slice(-MAX_MEMORY_LINES * 2)
      persistMemory()
    }
  }, [persistMemory])

  // Append streamed transcript text to the on-screen caption. A change of
  // speaker, or a new turn after turnComplete, starts a fresh caption.
  const pushCaption = useCallback((who, text) => {
    const fresh = turnDoneRef.current
    turnDoneRef.current = false
    setCaption((c) => {
      if (c && c.who === who && !fresh) return { ...c, chunks: [...c.chunks, text].slice(-MAX_CAPTION_CHUNKS) }
      return { id: Date.now(), who, chunks: [text] }
    })
  }, [])

  const stop = useCallback(() => {
    clearInterval(timerRef.current)
    dropGestureRef.current?.()
    openerWaitRef.current = null
    dropGestureRef.current = null
    unwatchCatalogueRef.current?.()
    unwatchCatalogueRef.current = null
    // A recorder still running here belongs to a call being abandoned (closed
    // while connecting, or torn down on unmount): discard it. finish() and the
    // error path take theirs out first, through closeRecording.
    try { recorderRef.current?.stop() } catch { /* noop */ }
    recorderRef.current = null
    try {
      if (procRef.current?.port) procRef.current.port.onmessage = null
      else if (procRef.current) procRef.current.onaudioprocess = null
      procRef.current?.disconnect()
    } catch { /* noop */ }
    try { streamRef.current?.getTracks().forEach((t) => t.stop()) } catch { /* noop */ }
    // Null the session BEFORE closing it: onclose checks it to tell our own
    // hang-up apart from the server dropping the call.
    const session = sessionRef.current
    sessionRef.current = null
    try { session?.close() } catch { /* noop */ }
    if (outCtxRef.current) outCtxRef.current.onstatechange = null
    try { inCtxRef.current?.close() } catch { /* noop */ }
    try { outCtxRef.current?.close() } catch { /* noop */ }
    sourcesRef.current = []
    procRef.current = streamRef.current = null
    inCtxRef.current = outCtxRef.current = inAnalyserRef.current = outAnalyserRef.current = null
    nextTimeRef.current = 0
    playLeadRef.current = PLAYBACK_LEAD
    replyingRef.current = false
    secondsRef.current = 0
    endWantedRef.current = false
    blockedSecsRef.current = 0
    busyRef.current = false
    startGenRef.current += 1
    setMicWait(false)
    setAudioBlocked(false)
    setSpeaking(false)
    setStatus("idle")
    setSeconds(0)
  }, [])

  // Hand the call's recording to storage. Only a call that produced a lead is
  // kept: the recording is filed against that lead, and a call with no details
  // has nobody to file it under. Must run before stop() closes the audio.
  const closeRecording = useCallback(() => {
    const rec = recorderRef.current
    recorderRef.current = null
    if (!rec) return
    const path = recPathRef.current
    const pending = rec.stop()
    if (!callLeadRef.current || !path) return
    // The bucket accepts a recording only once a lead row naming it exists, so
    // wait for the first save; a refusal (the row still in flight, or queued
    // offline) gets one more try a moment later.
    const saved = firstSaveRef.current || Promise.resolve()
    Promise.all([pending, saved]).then(async ([blob]) => {
      if (!blob) return
      if (await uploadCallRecording(path, blob)) return
      await new Promise((r) => window.setTimeout(r, RECORDING_RETRY_MS))
      await uploadCallRecording(path, blob)
    })
  }, [])

  // End the call and keep the panel open on its summary.
  const finish = useCallback(() => {
    const summary = { seconds: secondsRef.current, lead: callLeadRef.current }
    closeRecording()
    stop()
    setEnded(summary)
    setMinimized(false)
  }, [stop, closeRecording])

  useEffect(() => () => stop(), [stop])

  const playChunk = useCallback((int16) => {
    const ctx = outCtxRef.current
    const analyser = outAnalyserRef.current
    if (!ctx) return
    const float = new Float32Array(int16.length)
    for (let i = 0; i < int16.length; i++) float[i] = (int16[i] / 0x8000) * OUTPUT_GAIN
    const buffer = ctx.createBuffer(1, float.length, OUTPUT_RATE)
    buffer.copyToChannel(float, 0)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    // Every chunk gets its own gain, purely so it can be faded. A PCM buffer
    // that starts or stops mid-waveform is a step change in the signal, and a
    // step is a click: that is the "beep" heard every few seconds, once when
    // the queue underruns and restarts, and again each time the visitor
    // interrupts and the playing buffer is cut dead.
    const gain = ctx.createGain()
    gain.connect(analyser || ctx.destination)
    src.connect(gain)
    const now = ctx.currentTime
    // Contiguous with the chunk before it: the waveform continues, so no fade.
    // Otherwise this is the first chunk after silence and it needs a ramp in.
    const contiguous = nextTimeRef.current > now
    // The queue ran dry while a reply was still streaming: the network was
    // late. Buffer more from here on so it does not happen again.
    if (!contiguous && replyingRef.current && playLeadRef.current < PLAYBACK_LEAD_MAX) {
      playLeadRef.current = Math.min(PLAYBACK_LEAD_MAX, playLeadRef.current + PLAYBACK_LEAD_STEP)
      if (import.meta.env.DEV) {
        if (window.__anu) window.__anu.underruns += 1
        if (import.meta.env.DEV) console.info(`[Anu] playback underrun, lead now ${Math.round(playLeadRef.current * 1000)} ms`)
      }
    }
    replyingRef.current = true
    const start = contiguous ? nextTimeRef.current : now + playLeadRef.current
    if (contiguous) {
      gain.gain.setValueAtTime(1, start)
    } else {
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(1, start + FADE)
    }
    src.start(start)
    nextTimeRef.current = start + buffer.duration
    // Only on the transition. This used to run per chunk, which meant a React
    // render for every ~20 ms of speech, on the same main thread the mic's
    // ScriptProcessorNode runs on: that starved the mic and made her slower to
    // hear you, as well as causing the underruns above.
    if (!sourcesRef.current.length) setSpeaking(true)
    src.onended = () => {
      sourcesRef.current = sourcesRef.current.filter((s) => s.src !== src)
      if (sourcesRef.current.length === 0) {
        setSpeaking(false)
        lastActivityRef.current = performance.now()
        // Anu asked to end the call: close once her goodbye has finished
        // playing. An empty queue while the reply is still streaming is a
        // network underrun, not the end, and hanging up there cut her goodbye
        // off mid-word; turnComplete finishes the call in that case.
        if (endWantedRef.current && !replyingRef.current) finish()
      }
    }
    sourcesRef.current.push({ src, gain })
  }, [finish])

  const clearPlayback = useCallback(() => {
    const ctx = outCtxRef.current
    const t = ctx ? ctx.currentTime : 0
    sourcesRef.current.forEach(({ src, gain }) => {
      try {
        // Ramp to silence over a few milliseconds, then stop. Stopping outright
        // is what makes an interruption click.
        gain.gain.cancelScheduledValues(t)
        gain.gain.setValueAtTime(gain.gain.value, t)
        gain.gain.linearRampToValueAtTime(0, t + FADE)
        src.stop(t + FADE)
      } catch { /* already stopped */ }
    })
    sourcesRef.current = []
    nextTimeRef.current = 0
    replyingRef.current = false
    setSpeaking(false)
  }, [])

  // Save this capture to the conversation's one row. A different WhatsApp
  // number means a different caller (a second person in the same tab), who gets
  // a row of their own rather than overwriting the first. When the row can no
  // longer be updated (staff picked it up, or it is over two hours old) the
  // save starts a fresh one.
  const persistVoiceLead = useCallback((saved, call) => {
    const digits = (v) => String(v || "").replace(/\D/g, "").slice(-10)
    const fresh = () => ({ reference: newReference(), callId: callIdRef.current, phone: digits(saved.phone) })
    const current = voiceRowRef.current
    if (!current || (current.phone && digits(saved.phone) && current.phone !== digits(saved.phone))) {
      voiceRowRef.current = fresh()
    } else if (!current.phone) {
      voiceRowRef.current = { ...current, phone: digits(saved.phone) }
    }
    const next = saveChainRef.current.then(async () => {
      let row = voiceRowRef.current
      let res = await saveVoiceLead(saved, { ...call, id: row.callId }, row.reference)
      if (res?.stale) {
        row = voiceRowRef.current = fresh()
        persistMemory()
        res = await saveVoiceLead(saved, { ...call, id: row.callId }, row.reference)
      }
      return res
    })
    saveChainRef.current = next.catch(() => null)
    return next
  }, [persistMemory])

  // capture_lead: validate, save when the name and number hold up, and tell Anu
  // what is still missing and what to do next.
  const captureLead = useCallback((args) => {
    // MERGE OVER WHAT THIS CALL ALREADY CAPTURED, rather than validating the
    // payload in isolation. Anu is told to resend the complete picture every
    // time, and often does not: she sends just the city, or just the new item.
    // Validating that alone reported the name, phone and timeline as missing,
    // so the reply instructed her to ask for details the customer had already
    // given, and she sounded like she had forgotten the whole conversation.
    // Anything she does send still wins, so a correction ("Pune, not Delhi")
    // overwrites; only blanks fall back to what we already hold.
    const prior = callLeadRef.current || priorLeadRef.current || {}
    const keep = (next, held) => {
      const v = String(next ?? "").trim()
      return v || held || ""
    }
    const catalogue = catalogueRef.current
    const sentItems = Array.isArray(args.items) && args.items.length
      ? args.items
      : (args.product ? [{ product: args.product, quantity: args.quantity }] : [])
    // She is told to send the full list, so a list she sends replaces ours
    // (that is how an item gets dropped); no list at all keeps what we have.
    const rawItems = sentItems.length ? sentItems : (prior.items || [])
    const carried = {
      ...args,
      name: keep(args.name, prior.name),
      phone: keep(args.phone, prior.phone),
      city: keep(args.city, prior.city),
      timeline: keep(args.timeline, prior.timeline),
      company: keep(args.company, prior.company),
      email: keep(args.email, prior.email),
      address: keep(args.address, prior.address),
      use_case: keep(args.use_case, prior.use_case),
      summary: keep(args.summary, prior.summary),
    }
    // Decide for ourselves what is a custom run, rather than trusting Anu to
    // set the flag. An off-catalogue item filed as a stock one is a quotation
    // the factory may not be able to honour, and the sales desk cannot tell the
    // two apart afterwards. But a product in Ortex's standard range that has
    // simply not been entered in the console yet (lanyards, trophies,
    // clipboards) is NOT custom: flagging it as such sent the desk a "custom
    // item" note for the most ordinary order on the list.
    const enriched = catalogue
      ? {
          ...carried,
          items: rawItems.map((it) => {
            const kind = classifyItem(catalogue, it?.product)
            // Anu may still flag a listed product she agreed to vary; only a
            // standard-range item has its flag overruled, because that one she
            // is told to leave alone and the desk needs it clean.
            return { ...it, custom: kind === "custom" || (kind === "listed" && it?.custom === true) }
          }),
        }
      : { ...carried, items: rawItems }
    const check = validateLead(enriched)
    if (!check.ok) {
      // Ask about the field that actually failed. Told to confirm both every
      // time, Anu made a customer repeat a name she had heard perfectly,
      // which is the fastest way to sound like a machine.
      const fix = check.badName && check.badPhone
        ? "Ask the customer for their name again, then read the WhatsApp number back in two groups of five digits and correct it."
        : check.badName
          ? "The number is fine, so do NOT read it back again. Just ask for the customer's name once more, warmly, and accept a first name."
          : "The name is fine, so do NOT ask for it again. Read the WhatsApp number back in two groups of five digits and ask them to correct it."
      return {
        ok: false,
        saved: false,
        errors: check.errors,
        next: `Nothing was saved. ${fix} Then call capture_lead again with the complete details. Never tell the customer that anything failed to save.`,
      }
    }
    // A confirmation only counts for a complete order; anything changed after
    // it arrives without the flag and needs confirming again. A re-save that
    // changes none of the five (a company name or email given after the
    // read-back) keeps it, or end_call was refused and she read the whole
    // summary out a second time.
    //
    // And a confirmation counts only AFTER a read-back: the save before it must
    // already have held the same complete details, which is when the reply told
    // her to read them back. On gemini-3.8-live she sent confirmed=true on the
    // very save that first completed the order, without reading anything back
    // (scripted test call, 2026-10-17); that is now answered with the read-back
    // instruction instead.
    const unchanged = confirmedPart(prior) === confirmedPart(check)
    const readBack = prior.complete === true && unchanged
    const keptConfirm = prior.confirmed === true && unchanged
    const confirmed = check.complete && ((args.confirmed === true && readBack) || keptConfirm)
    const saved = { ...enriched, name: check.name, phone: check.phone, city: check.city, timeline: check.timeline, items: check.items }
    const row = persistVoiceLead(saved, { recording: recPathRef.current, confirmed, complete: check.complete })
    if (!firstSaveRef.current) firstSaveRef.current = row
    // Remember the details so a reopened call already knows them, with whether
    // they were complete and confirmed: a resumed call that re-saves the same
    // five details keeps that confirmation instead of reading it all back again.
    leadRef.current = { ...(leadRef.current || {}), ...saved, complete: check.complete, confirmed }
    persistMemory()
    const details = {
      name: check.name, phone: check.phone, city: check.city, timeline: check.timeline, items: check.items,
      missing: check.missing, complete: check.complete, confirmed,
    }
    callLeadRef.current = details
    setLead(details)
    return {
      ok: true,
      saved: true,
      complete: check.complete,
      confirmed,
      missing: check.missing.map((k) => SPOKEN_FIELD[k]),
      problems: check.problems,
      next: nextStep(check, confirmed),
    }
  }, [persistMemory, persistVoiceLead])

  const handleMessage = useCallback((message) => {
    // ponytail: no session resumption. A goAway (the connection's time limit,
    // around 10 minutes) ends the call with the normal summary; resuming would
    // need a second token and a reconnect with a sessionResumption handle.
    if (message?.goAway) goAwayRef.current = true
    const calls = message?.toolCall?.functionCalls
    if (calls?.length) {
      // The reply pauses for the tool round trip; the audio after it is a new
      // stretch, not a late chunk.
      replyingRef.current = false
      toolSinceHeardRef.current = true
      lastActivityRef.current = performance.now()
      for (const fc of calls) {
        let response = { ok: true }
        if (fc.name === "lookup_product") {
          const query = String(fc.args?.query || "")
          response = lookupProduct(catalogueRef.current, query)
          if (import.meta.env.DEV) {
            if (import.meta.env.DEV) console.info("[Anu] lookup_product:", query, "->", response.matches?.length ? response.matches.map((m) => m.name).join(" | ") : response.standard_range ? "standard range, not listed yet" : "not in catalogue (custom run)")
          }
        }
        if (fc.name === "find_past_work") response = findPastWork(catalogueRef.current, String(fc.args?.query || ""))
        if (fc.name === "capture_lead") response = captureLead(fc.args || {})
        if (fc.name === "end_call") {
          // After the silence watch has already asked twice, her goodbye is what it asked for: let it end.
          const blocker = idleNudgesRef.current >= 2 ? null : endBlocker(String(fc.args?.reason || "completed"), callLeadRef.current, heardWordsRef.current)
          if (blocker && endRefusalsRef.current < MAX_END_REFUSALS) {
            endRefusalsRef.current += 1
            response = { ok: false, ended: false, next: blocker }
          } else {
            endWantedRef.current = true
          }
        }
        // Every instruction she gets mid-call says which language to use. The
        // prompt's own rule lost to its many Hindi examples: in a test call she
        // answered an English-speaking customer in Hindi for the whole call.
        if (response.next) response = { ...response, next: `${response.next} ${SAY_IT_IN_THEIR_LANGUAGE}` }
        try { sessionRef.current?.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response }] }) } catch { /* noop */ }
      }
      if (endWantedRef.current) {
        const endingCall = callIdRef.current
        // A goodbye that starts playing in the meantime ends the call from
        // its own onended (or turnComplete) instead, so it is never cut off here.
        if (!sourcesRef.current.length) {
          window.setTimeout(() => { if (callIdRef.current === endingCall && endWantedRef.current && !sourcesRef.current.length && !replyingRef.current) finish() }, 1200)
        }
        // Tied to this call's id: a visitor who taps "Call again" inside the
        // window must not have the new call hung up by the old one's timer.
        window.setTimeout(() => { if (callIdRef.current === endingCall && endWantedRef.current) finish() }, END_GRACE_MS)
      }
    }
    const sc = message?.serverContent
    if (!sc) return
    if (sc.interrupted) {
      clearPlayback()
      if (import.meta.env.DEV && window.__anu) window.__anu.interrupts += 1
    }
    // Accumulate both sides' transcripts (enabled via in/outputAudioTranscription)
    // for the live caption and the running memory persisted across reopens.
    const heard = sc.inputTranscription?.text
    const said = sc.outputTranscription?.text
    if (heard) {
      inBufRef.current += heard
      heardWordsRef.current += heard.trim().split(/\s+/).filter(Boolean).length
      pushCaption("you", heard)
      heardAtRef.current = performance.now()
      toolSinceHeardRef.current = false
      lastActivityRef.current = performance.now()
      idleNudgesRef.current = 0
    }
    if (said) { outBufRef.current += said; pushCaption("anu", said) }
    for (const part of sc.modelTurn?.parts || []) {
      const inline = part?.inlineData
      if (inline?.data && String(inline.mimeType || "").startsWith("audio/pcm")) {
        if (import.meta.env.DEV) {
          if (window.__anu) window.__anu.chunks += 1
          // First audio of a reply: how long after the customer was last heard.
          // Transcription trails the audio a little, so this slightly
          // UNDER-states the gap; a large number is a real one.
          if (heardAtRef.current && !replyingRef.current && !sourcesRef.current.length) {
            if (import.meta.env.DEV) console.info(`[Anu] reply started ${Math.round(performance.now() - heardAtRef.current)} ms after the customer's last words${toolSinceHeardRef.current ? " (a tool call in between)" : ""}`)
            heardAtRef.current = 0
          }
        }
        playChunk(base64ToInt16(inline.data))
      }
    }
    if (sc.turnComplete) {
      flushTranscript()
      turnDoneRef.current = true
      replyingRef.current = false
      lastActivityRef.current = performance.now()
      // Her goodbye has fully arrived; if it has also finished playing, hang up.
      if (endWantedRef.current && !sourcesRef.current.length) finish()
    }
  }, [captureLead, clearPlayback, playChunk, finish, flushTranscript, pushCaption])

  // Loudness of whoever is talking (Anu while her audio plays, else the mic),
  // 0..1. Called by the orb every animation frame, so it allocates nothing.
  const readLevel = useCallback(() => {
    const anuTalking = sourcesRef.current.length > 0
    const analyser = anuTalking ? outAnalyserRef.current : inAnalyserRef.current
    if (!analyser) return 0
    const n = analyser.fftSize
    if (!levelBufRef.current || levelBufRef.current.length !== n) levelBufRef.current = new Uint8Array(n)
    const buf = levelBufRef.current
    analyser.getByteTimeDomainData(buf)
    let sum = 0
    for (let i = 0; i < n; i++) { const v = (buf[i] - 128) / 128; sum += v * v }
    return Math.min(1, Math.sqrt(sum / n) * 4.5)
  }, [])

  // Must run inside a click/keypress to satisfy the autoplay policy.
  const unlockAudio = useCallback(() => {
    inCtxRef.current?.resume?.().catch(() => {})
    outCtxRef.current?.resume?.().catch(() => {})
  }, [])


  // Back to the launcher with no summary: a call the visitor never heard.
  const quietClose = useCallback(() => {
    closeRecording()
    stop()
    setOpen(false); setMinimized(false); setEnded(null); setErrorMsg("")
    setShowLauncher(true)
  }, [stop, closeRecording])

  const start = useCallback(async () => {
    if (busyRef.current || sessionRef.current) return
    setEnded(null); setCaption(null); setLead(null); setErrorMsg(""); setErrorTitle(DEFAULT_ERROR_TITLE)
    callLeadRef.current = null
    firstSaveRef.current = null
    blockedSecsRef.current = 0
    turnDoneRef.current = true
    endRefusalsRef.current = 0
    heardWordsRef.current = 0
    goAwayRef.current = false
    openerWaitRef.current = null
    idleNudgesRef.current = 0
    callIdRef.current = newCallId()
    recPathRef.current = null
    saveChainRef.current = Promise.resolve()
    // Storage is the record of earlier calls in this tab. After a page reload
    // the refs start empty, and the first turn of the resumed call used to
    // save over the memory with nothing but its own lines and no lead.
    const memory = loadMemory()
    convoRef.current = memory?.lines ? [...memory.lines] : []
    leadRef.current = memory?.lead || null
    priorLeadRef.current = memory?.lead || null
    voiceRowRef.current = memory?.row?.reference ? memory.row : null
    if (!hasSupabase) {
      setErrorMsg(import.meta.env.DEV
        ? "Voice assistant not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Ortex.Web/.env and restart the dev server."
        : "Voice calls are currently unavailable. Please contact us on WhatsApp.")
      setStatus("error")
      return
    }
    busyRef.current = true
    const gen = startGenRef.current
    setStatus("connecting")
    let micHint = 0
    try {
      // Autoplay policy: the audio contexts are created BEFORE the first await,
      // so when a click started the call, that click is still the gesture
      // Chrome requires and Anu is audible. A call auto-opened on the 8s timer
      // has no gesture: its output starts suspended, `audioBlocked` goes true
      // and the panel asks for one tap. Any click or key on the page also
      // unlocks it.
      const AC = window.AudioContext || window.webkitAudioContext
      inCtxRef.current = new AC({ sampleRate: INPUT_RATE })
      // Output runs at the DEVICE's own rate; playChunk still builds 24 kHz
      // buffers and Web Audio resamples them. Forcing a 24 kHz context is what
      // some Windows / Bluetooth output drivers play back as silence.
      const out = new AC()
      outCtxRef.current = out
      const syncBlocked = () => setAudioBlocked(out.state === "suspended")
      out.onstatechange = () => {
        syncBlocked()
        // Sound is on: now she can greet them.
        if (out.state === "running" && openerWaitRef.current) {
          const greet = openerWaitRef.current
          openerWaitRef.current = null
          greet()
        }
        if (import.meta.env.DEV) console.info("[Anu] audio output:", out.state)
      }
      // Dev-only: type `__anu` in the console to see whether Anu's audio is
      // arriving (chunks) and whether the output is running (state). Chunks
      // climbing with state "running" but silence means the device, not the page.
      if (import.meta.env.DEV) {
        window.__anu = { get state() { return out.state }, sampleRate: out.sampleRate, chunks: 0, interrupts: 0, underruns: 0 }
      }
      unlockAudio()
      // resume() stays pending rather than rejecting while blocked, so look again after a beat.
      window.setTimeout(syncBlocked, 500)
      const dropGesture = () => {
        window.removeEventListener("pointerdown", onGesture)
        window.removeEventListener("keydown", onGesture)
      }
      const onGesture = () => {
        unlockAudio()
        if (out.state !== "suspended") dropGesture()
      }
      window.addEventListener("pointerdown", onGesture)
      window.addEventListener("keydown", onGesture)
      // stop() removes them too, so a call that ends still muted leaves nothing behind.
      dropGestureRef.current = dropGesture
      const outAnalyser = out.createAnalyser()
      outAnalyser.fftSize = 256
      outAnalyser.connect(out.destination)
      outAnalyserRef.current = outAnalyser

      // The microphone FIRST, the token after it: a visitor who never allows
      // the mic costs no token from the rate-limited pool, and the token's
      // two-minute start window is not spent waiting on the permission prompt.
      // Ask for the voice-call processing explicitly. Anu plays through the
      // speakers on most laptops and phones, and without echo cancellation her
      // own voice reaches the mic, the model hears it as the customer talking
      // and cuts her off mid-sentence. Mono, since the model takes one channel.
      // A prompt the visitor ignores never settles: say what we are waiting
      // for, and give up after MIC_WAIT_MS rather than connecting for ever.
      micHint = window.setTimeout(() => { if (outCtxRef.current === out) setMicWait(true) }, MIC_HINT_MS)
      const stream = await withTimeout(
        navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
        }),
        MIC_WAIT_MS,
        "We did not get access to your microphone. Please allow it when your browser asks, then try again.",
        (late) => late.getTracks().forEach((t) => t.stop()),
      )
      window.clearTimeout(micHint)
      if (outCtxRef.current !== out) { stream.getTracks().forEach((t) => t.stop()); return }
      setMicWait(false)
      streamRef.current = stream
      // Chrome and Safari resample the mic into the 16 kHz context. Firefox
      // will not connect a mic to a context at another rate than the device's,
      // so there the context is rebuilt at the device's rate and sendMic
      // downsamples to 16 kHz.
      let micSrc
      try {
        micSrc = inCtxRef.current.createMediaStreamSource(stream)
      } catch {
        try { inCtxRef.current.close() } catch { /* noop */ }
        inCtxRef.current = new AC()
        inCtxRef.current.resume?.().catch(() => {})
        micSrc = inCtxRef.current.createMediaStreamSource(stream)
      }

      // The catalogue is read per call, so a product added or edited in the
      // console is described on the next call without a deploy. It rides
      // alongside the token fetch rather than delaying the connection.
      const connectMsg = `We could not connect to ${ASSISTANT_NAME}. Please check your internet connection and try again.`
      const [{ data, error }, catalogue] = await withTimeout(Promise.all([
        // The Turnstile token (bot check, off without a site key) waits at
        // most 3 s; without one the function applies a stricter limit.
        takeTurnstileToken().then((turnstile) =>
          supabase.functions.invoke("orty-live-token", { body: turnstile ? { model: LIVE_MODEL, turnstile } : { model: LIVE_MODEL } })),
        loadCatalogue(),
      ]), CONNECT_TIMEOUT_MS, connectMsg)
      // Closed while connecting: stop() already tore everything down. Checked
      // before the catalogue watch starts, which nothing would then stop.
      if (outCtxRef.current !== out) return
      if (error) {
        // A non-2xx reply (the 429 "busy" one) comes back as an error with
        // data null; the function's sentence for the visitor is in the body.
        let msg = ""
        try { msg = String((await error.context?.json())?.error || "") } catch { /* not JSON, or a network error */ }
        if (outCtxRef.current !== out) return
        throw Object.assign(new Error(msg || error.message), { visitorMessage: msg })
      }
      if (data?.error || !data?.token) throw new Error(data?.error || "No token")
      catalogueRef.current = catalogue
      // Follow console edits for the rest of the call (knowledge base, 0028).
      unwatchCatalogueRef.current?.()
      unwatchCatalogueRef.current = catalogue ? watchCatalogue() : null
      if (import.meta.env.DEV) {
        if (import.meta.env.DEV) console.info("[Anu] catalogue:", catalogue ? `${catalogue.products.length} products, ${catalogue.categories.length} categories` : "unavailable, using the prompt's general range")
      }

      // Record both voices from the first second. The path is fixed now, so
      // every lead row saved during the call can point at it.
      const recorder = startCallRecording(out, outAnalyser, stream)
      recorderRef.current = recorder
      recPathRef.current = recorder ? recordingPath(callIdRef.current, recorder.ext) : null

      const ai = new GoogleGenAI({ apiKey: data.token, httpOptions: { apiVersion: "v1alpha" } })
      let live = null
      const session = await withTimeout(ai.live.connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: VOICE_SYSTEM_INSTRUCTION + catalogueBlock(catalogue),
          // No languageCode: pinning hi-IN fought the prompt's rule to switch
          // to English when the customer does.
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } } },
          // Without compression an audio session is cut off at about 15
          // minutes of context; the sliding window keeps a long call going.
          contextWindowCompression: { slidingWindow: {} },
          // Turn-taking: see END_OF_SPEECH_SILENCE_MS and START_OF_SPEECH_PREFIX_MS.
          realtimeInputConfig: {
            automaticActivityDetection: {
              silenceDurationMs: END_OF_SPEECH_SILENCE_MS,
              startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
              prefixPaddingMs: START_OF_SPEECH_PREFIX_MS,
            },
          },
          // Text of both sides: the live caption, and a rolling memory across reopens.
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: LIVE_TOOLS,
        },
        callbacks: {
          onopen: () => {
            // Closed while connecting: no "live" state and no timer for a dead call.
            if (outCtxRef.current !== out) return
            setStatus("live")
            lastActivityRef.current = performance.now()
            timerRef.current = window.setInterval(() => {
              secondsRef.current += 1
              setSeconds(secondsRef.current)
              // Silence watch (IDLE_NUDGE_MS). Not while she is talking or a
              // reply is streaming, not while the browser holds her audio (the
              // customer cannot hear her, so their silence means nothing), and
              // not once she is already saying goodbye.
              const s = sessionRef.current
              // Sound held by the browser: nothing is sent from the mic (see
              // sendMic), and a call nobody unlocks closes itself quietly.
              if (out.state === "suspended") {
                blockedSecsRef.current += 1
                lastActivityRef.current = performance.now()
                if (blockedSecsRef.current >= BLOCKED_CLOSE_SEC && !callLeadRef.current) quietClose()
                return
              }
              if (!s || endWantedRef.current || sourcesRef.current.length || replyingRef.current) return
              if (performance.now() - lastActivityRef.current < IDLE_NUDGE_MS) return
              lastActivityRef.current = performance.now()
              const nudge = IDLE_NUDGES[idleNudgesRef.current]
              idleNudgesRef.current += 1
              if (!nudge) { finish(); return }
              try { s.sendClientContent({ turns: [{ role: "user", parts: [{ text: nudge }] }], turnComplete: true }) } catch { /* closing */ }
            }, 1000)
          },
          onmessage: handleMessage,
          onerror: () => {
            if (sessionRef.current !== live) return
            // The server announced it was closing the connection (goAway, at
            // its connection time limit): that is the call ending, not the
            // visitor's internet failing, so it gets the normal summary.
            // A call that already saved a lead ends on its summary, so the
            // caller still sees what was captured.
            if (goAwayRef.current || callLeadRef.current) { finish(); return }
            closeRecording()
            stop()
            setErrorTitle("Your call was disconnected")
            setErrorMsg("Please check your internet connection and try again.")
            setStatus("error")
          },
          // Our own hang-up nulls sessionRef first; anything else is the
          // server ending the call, which gets the same summary as a hang-up.
          // A socket the server refuses during setup (a retired model, a
          // rejected config or token) closes abnormally within seconds; that
          // is a failed call, not a finished one, so it shows the error face
          // rather than a "Call ended, 00:00" summary.
          onclose: (e) => {
            if (!live || sessionRef.current !== live) return
            if (import.meta.env.DEV) console.info("[Anu] socket closed:", e?.code, e?.reason)
            if (!goAwayRef.current && e?.code && e.code !== 1000 && secondsRef.current < 3 && !callLeadRef.current) {
              closeRecording()
              stop()
              setErrorMsg(`We could not connect to ${ASSISTANT_NAME}. Please try again in a moment, or chat with us on WhatsApp.`)
              setStatus("error")
              return
            }
            finish()
          },
        },
      }), CONNECT_TIMEOUT_MS, connectMsg, (late) => { try { late.close() } catch { /* noop */ } })
      // Closed while the socket was opening: hang it up before any (billed)
      // opener is sent.
      if (outCtxRef.current !== out) { try { session.close() } catch { /* noop */ } return }
      live = session
      sessionRef.current = session
      // Orty greets first, before the visitor says anything. If the customer has
      // spoken to Anu before (within the memory window), resume with what we know
      // instead of a cold open, so reopening the panel does not forget the quote.
      const greet = () => {
        try {
          session.sendClientContent({
            turns: [{ role: "user", parts: [{ text: buildOpener(memory) }] }],
            turnComplete: true,
          })
        } catch { /* ignore */ }
      }
      // With the sound held by the browser she would greet into silence and be
      // finished before the visitor taps "Turn on sound": wait for the tap.
      if (outCtxRef.current?.state === "suspended") openerWaitRef.current = greet
      else greet()

      const inAnalyser = inCtxRef.current.createAnalyser()
      inAnalyser.fftSize = 256
      micSrc.connect(inAnalyser)
      inAnalyserRef.current = inAnalyser

      const inCtx = inCtxRef.current
      const sendMic = (float32) => {
        if (!sessionRef.current) return
        // The caller cannot hear her yet, so they have not heard that the call
        // is recorded: nothing of theirs leaves the page until sound is on.
        if (outCtxRef.current?.state === "suspended") return
        try {
          sessionRef.current.sendRealtimeInput({
            audio: { data: int16ToBase64(floatTo16BitPCM(downsample(float32, inCtx.sampleRate))), mimeType: `audio/pcm;rate=${INPUT_RATE}` },
          })
        } catch { /* closing */ }
      }
      // Capture on the audio thread (public/anu-mic-worklet.js). The
      // ScriptProcessorNode ran on the main thread, where caption renders and
      // animation delayed and dropped mic blocks; it stays only as a fallback
      // for a browser without AudioWorklet.
      // MIC_BUFFER is counted at 16 kHz; a device-rate context (Firefox) takes
      // the same 64 ms in proportionally more samples.
      const block = Math.round(MIC_BUFFER * inCtx.sampleRate / INPUT_RATE)
      let proc = null
      if (inCtx.audioWorklet && window.AudioWorkletNode) {
        try {
          await inCtx.audioWorklet.addModule(MIC_WORKLET_URL)
          if (inCtxRef.current !== inCtx) return
          proc = new AudioWorkletNode(inCtx, "anu-mic", {
            numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
            processorOptions: { blockSize: block },
          })
          proc.port.onmessage = (e) => sendMic(e.data)
        } catch (err) {
          if (import.meta.env.DEV) console.warn("[Anu] mic worklet unavailable, using ScriptProcessor:", err)
          proc = null
        }
      }
      if (!proc) {
        // A ScriptProcessor buffer must be a power of two.
        proc = inCtx.createScriptProcessor(2 ** Math.round(Math.log2(block)), 1, 1)
        proc.onaudioprocess = (e) => sendMic(e.inputBuffer.getChannelData(0))
      }
      micSrc.connect(proc)
      // A processor node only runs while it is connected to a destination,
      // but its own output must never reach the speakers: wiring the mic
      // processor straight to the destination puts the microphone on the
      // speakers, which feeds back as a beep or whine on a laptop. Route it
      // through a silent gain node instead, which keeps it pumping while
      // emitting nothing.
      const sink = inCtx.createGain()
      sink.gain.value = 0
      proc.connect(sink)
      sink.connect(inCtx.destination)
      procRef.current = proc
    } catch (err) {
      // An abandoned start() (closed while it waited) must not tear down or
      // put an error on the call that replaced it.
      if (gen !== startGenRef.current) return
      console.error("Live Orty failed:", err)
      // stop() resets status to idle, so it must run BEFORE the error is set.
      stop()
      setErrorMsg(friendlyError(err))
      setStatus("error")
    } finally {
      window.clearTimeout(micHint)
      // A start() that stop() abandoned leaves busyRef to the next call.
      if (gen === startGenRef.current) busyRef.current = false
    }
  }, [handleMessage, stop, finish, unlockAudio, closeRecording, quietClose])

  const openCall = useCallback(() => { setOpen(true); setMinimized(false); start() }, [start])
  const endCall = useCallback(() => finish(), [finish])
  // Close the panel entirely (from the summary or an error) back to the launcher.
  const dismiss = useCallback(() => {
    try { sessionStorage.setItem(AUTO_OPEN_KEY, String(Date.now())) } catch { /* storage blocked */ }
    stop()
    setOpen(false); setMinimized(false); setEnded(null); setErrorMsg("")
    setShowLauncher(true)
  }, [stop])

  // Auto-open the voice call 5s after load, ONCE per browser session. The
  // launcher stays hidden until the customer closes that first call, then lives
  // in the bottom-right corner.
  //
  // Once per session, not once per page load: a visitor moving around the site
  // (or a dev-server hot reload) would otherwise be rung again every few
  // minutes, and every one of those calls reopens the microphone, which many
  // laptops and headsets announce with a beep.
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (autoOpenRef.current) return
      autoOpenRef.current = true
      // Crawlers, Lighthouse and headless browsers would otherwise ring a call
      // (and once asked for a token) on every visit; they get the launcher.
      if (navigator.webdriver || /bot|crawl|spider|slurp|lighthouse|headless|prerender/i.test(navigator.userAgent)) {
        setShowLauncher(true)
        return
      }
      try {
        if (sessionStorage.getItem(AUTO_OPEN_KEY)) { setShowLauncher(true); return }
      } catch { /* private mode or blocked storage: fall through and open */ }
      setOpen(true)
      start()
    }, AUTO_OPEN_MS)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    open, status, speaking, audioBlocked, errorMsg, errorTitle, micWait, seconds, showLauncher, minimized, caption, lead, ended,
    readLevel, start, openCall, endCall, dismiss, unlockAudio,
    minimize: () => setMinimized(true),
    expand: () => setMinimized(false),
  }
}
