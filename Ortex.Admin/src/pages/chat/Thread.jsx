import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "../../components/ui/Ui"
import { ArrowLeft, Info, Bell, Trash2, Sparkles, AlertTriangle } from "../../components/ui/Icons"
import { cn } from "../../lib/cn"
import { conversationTitle, firstName, isMultiPerson, memberLine, parseTeamUpdate, peerOf, threadSections } from "../../lib/chat"
import { useChatThread, patchConversation } from "../../hooks/useChat"
import { useTypingSignal } from "../../hooks/useChatPresence"
import { useAssistantChat } from "../../components/chat/useAssistantChat"
import { TEAM_TITLES } from "../../lib/anuIntent"
import { chat } from "../../services/chat"
import { isAdmin } from "../../lib/roles"
import { ConversationAvatar, ANU_PHOTO } from "./parts"
import MessageBubble from "./MessageBubble"
import Composer from "./Composer"
import { friendlyError } from "../../lib/friendlyError"

const ANU_SUGGESTIONS = [
  "What needs my attention today?",
  "Who is not in today?",
  "Daily update for my team",
  "Sales this month",
  "New leads this week",
  "What's new in the console?",
]

export default function Thread({ conv, meId, profile, presence, onBack, onInfo }) {
  const thread = useChatThread(conv.id)
  const isAnu = conv.kind === "assistant"
  const assistant = useAssistantChat({ profile, thread })
  const { typing, stop } = useTypingSignal(isAnu ? null : conv.id)
  const [replyTo, setReplyTo] = useState(null)
  const [editing, setEditing] = useState(null)
  const scroller = useRef(null)
  const atBottom = useRef(true)
  const prevHeight = useRef(0)
  const lastId = useRef(null)
  const [newBelow, setNewBelow] = useState(false) // arrived while scrolled up

  const members = useMemo(() => new Map((conv.members || []).map((m) => [m.id, m])), [conv.members])
  const sections = useMemo(() => threadSections(thread.messages), [thread.messages])
  const byId = useMemo(() => new Map(thread.messages.map((m) => [m.id, m])), [thread.messages])
  // Orty's daily updates, read back into numbers: each draws as a report card,
  // and together they give that card its trend (TeamUpdateCard.jsx).
  const updates = useMemo(() => {
    const map = new Map()
    for (const m of thread.messages) {
      if (m.kind !== "bot" || m.deleted_at) continue
      const report = parseTeamUpdate(m.body)
      if (report) map.set(m.id, { day: typeof m.meta?.day === "string" ? m.meta.day : String(m.created_at).slice(0, 10), report })
    }
    return { byId: map, posts: [...map.values()] }
  }, [thread.messages])

  useEffect(() => { setReplyTo(null); setEditing(null); setNewBelow(false); atBottom.current = true }, [conv.id])

  // Stick to the bottom as messages arrive, unless the reader has scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    if (prevHeight.current && !atBottom.current && el.scrollHeight > prevHeight.current && el.scrollTop < 40) {
      el.scrollTop = el.scrollHeight - prevHeight.current // older page loaded above: keep position
    } else if (atBottom.current) {
      el.scrollTop = el.scrollHeight
    }
    prevHeight.current = el.scrollHeight
    // A new LAST message while the reader is up the thread: offer the pill.
    const last = thread.messages[thread.messages.length - 1]?.id || null
    if (last && lastId.current && last !== lastId.current && !atBottom.current) setNewBelow(true)
    lastId.current = last
  }, [thread.messages, assistant.thinking, assistant.steps])

  const onScroll = async () => {
    const el = scroller.current
    if (!el) return
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (atBottom.current) setNewBelow(false)
    if (el.scrollTop < 40 && thread.hasMore && !thread.loading) {
      prevHeight.current = el.scrollHeight
      await thread.loadOlder().catch(() => {})
    }
  }

  const send = async ({ body, file }) => {
    atBottom.current = true
    stop()
    if (isAnu) return assistant.ask(body)
    const reply = replyTo
    setReplyTo(null)
    try {
      await thread.send({ body, file, replyTo: reply?.id || null })
    } catch { /* shown on the bubble with Retry */ }
  }

  const saveEdit = async (m, body) => {
    setEditing(null)
    try {
      await chat.edit(m.id, body)
      thread.setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, body, edited_at: new Date().toISOString() } : x)))
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const remove = async (m) => {
    if (!window.confirm("Delete this message for everyone?")) return
    try {
      await chat.remove(m.id)
      thread.setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, body: null, attachment: null, meta: null, deleted_at: new Date().toISOString() } : x)))
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const toggleMute = async () => {
    const muted = !conv.muted
    patchConversation(conv.id, { muted })
    try { await chat.setMuted(conv.id, muted) } catch (e) { patchConversation(conv.id, { muted: !muted }); toast.error(friendlyError(e)) }
  }

  const clearAnu = async () => {
    if (!window.confirm("Clear your conversation with Orty? This cannot be undone.")) return
    try {
      await chat.clearAssistant()
      thread.setMessages([])
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  // Header subtitle: typing beats online beats the member list.
  const typers = [...(presence?.typing.get(conv.id) || [])].filter((id) => id !== meId)
  const peer = peerOf(conv, meId)
  const subtitle = isAnu
    ? "Assistant · answers straight from the database"
    : typers.length
      ? isMultiPerson(conv) ? `${typers.map((id) => firstName(members.get(id)?.name)).join(", ")} typing…` : "typing…"
      : conv.kind === "team"
        ? `${conv.members?.length || 0} members · Orty posts the daily update and attendance here`
        : conv.kind === "group"
        ? memberLine(conv, meId)
        : peer && presence?.online.has(peer.id) ? "Online" : peer?.active === false ? "Account deactivated" : "Offline"

  const empty = !thread.loading && !thread.messages.length

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-[70px] flex-none items-center gap-3 border-b border-border bg-card px-4">
        <button type="button" onClick={onBack} className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-accent lg:hidden" aria-label="Back to chats">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button type="button" onClick={isMultiPerson(conv) ? onInfo : undefined} className={cn("flex min-w-0 flex-1 items-center gap-3 text-left", !isMultiPerson(conv) && "cursor-default")}>
          <ConversationAvatar conv={conv} meId={meId} online={presence?.online} size="h-10 w-10" />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold text-foreground">{conversationTitle(conv, meId)}</span>
            <span className={cn("block truncate text-xs", typers.length ? "font-medium text-success-text" : "text-muted-foreground")}>{subtitle}</span>
          </span>
        </button>
        <div className="flex flex-none items-center gap-1">
          {!isAnu && (
            <button type="button" onClick={toggleMute} className={cn("grid h-9 w-9 place-items-center rounded-full hover:bg-accent", conv.muted ? "text-warning-text" : "text-muted-foreground")} title={conv.muted ? "Unmute notifications" : "Mute notifications"} aria-label={conv.muted ? "Unmute" : "Mute"}>
              <Bell className="h-5 w-5" />
            </button>
          )}
          {isMultiPerson(conv) && (
            <button type="button" onClick={onInfo} className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-accent" title="Group info" aria-label="Group info">
              <Info className="h-5 w-5" />
            </button>
          )}
          {isAnu && thread.messages.length > 0 && (
            <button type="button" onClick={clearAnu} className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-destructive" title="Clear conversation" aria-label="Clear conversation">
              <Trash2 className="h-5 w-5" />
            </button>
          )}
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
      {newBelow && (
        <Button
          size="sm"
          className="absolute bottom-3 left-1/2 z-[2] -translate-x-1/2"
          onClick={() => {
            const el = scroller.current
            if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
            setNewBelow(false)
          }}
        >
          New messages
        </Button>
      )}
      <div ref={scroller} onScroll={onScroll} className="scroll-thin min-h-0 flex-1 overflow-y-auto bg-subtle px-4 py-3 sm:px-6">
        {thread.loading && <ThreadSkeleton />}
        {thread.error && <p className="py-10 text-center text-sm text-destructive-text">{thread.error}</p>}
        {thread.hasMore && !thread.loading && (
          <div className="flex justify-center py-2">
            <Button size="sm" variant="outline" onClick={() => thread.loadOlder().catch(() => {})}>Load earlier messages</Button>
          </div>
        )}

        {empty && isAnu && <AnuWelcome name={firstName(profile?.name)} onAsk={(q) => send({ body: q })} disabled={assistant.thinking} />}
        {empty && !isAnu && (
          <div className="flex h-full flex-col items-center justify-center py-10 text-center">
            <ConversationAvatar conv={conv} meId={meId} online={presence?.online} size="h-16 w-16" />
            <p className="mt-3 text-sm font-medium text-foreground">{conversationTitle(conv, meId)}</p>
            <p className="mt-1 max-w-xs text-[13px] text-muted-foreground">Say hello. Messages here are visible only to the people in this chat.</p>
          </div>
        )}

        {sections.map((s) => (
          <section key={s.key}>
            <div className="sticky top-0 z-[1] flex justify-center py-2">
              <span className="rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground">{s.label}</span>
            </div>
            {s.items.map((item) => (
              <MessageBubble
                key={item.message.id}
                item={item}
                conv={conv}
                meId={meId}
                members={members}
                replied={item.message.reply_to ? byId.get(item.message.reply_to) : null}
                onReply={(m) => { setEditing(null); setReplyTo(m) }}
                onEdit={(m) => { setReplyTo(null); setEditing(m) }}
                onDelete={remove}
                onRetry={(m) => thread.retry(m).catch(() => {})}
                onDiscard={thread.discard}
                update={updates.byId.get(item.message.id) || null}
                updatePosts={updates.posts}
              />
            ))}
          </section>
        ))}

        {isAnu && assistant.thinking && <AnuThinking steps={assistant.steps} />}
        {isAnu && assistant.pending && (
          <div className="mt-3 max-w-md rounded-2xl border border-warning/40 bg-card p-3.5 animate-row-in" role="alert">
            <p className="text-[13px] font-semibold text-foreground">Send to {TEAM_TITLES[assistant.pending.team]}?</p>
            <p className="mt-1 whitespace-pre-wrap rounded-lg bg-well px-3 py-2 text-[13px] text-foreground">{assistant.pending.body}</p>
            <p className="mt-1.5 text-xs text-muted-foreground">It goes out under your name.</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={assistant.confirmSend} className="flex-1">Send</Button>
              <Button size="sm" variant="outline" onClick={assistant.cancelSend} className="flex-1">Cancel</Button>
            </div>
          </div>
        )}
        {isAnu && assistant.error && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-destructive/10 px-3.5 py-2.5 text-[13px] text-destructive-text">
            <AlertTriangle className="mt-px h-4 w-4 flex-none" />
            <span className="flex-1">{assistant.error}</span>
            <button type="button" onClick={assistant.clearError} className="font-semibold hover:underline">Dismiss</button>
          </div>
        )}
      </div>
      </div>

      {/* The database refuses it too (chat_send, migration 0069). */}
      {conv.kind === "team" && conv.team === "everyone" && !isAdmin(profile) ? (
        <p className="flex-none border-t border-border bg-card px-4 py-3.5 text-center text-[13px] text-muted-foreground">Only admins can post here.</p>
      ) : (
      <Composer
        key={conv.id}
        onSend={send}
        onEditSave={saveEdit}
        onTyping={typing}
        replyTo={replyTo}
        editing={editing}
        onCancel={() => { setReplyTo(null); setEditing(null) }}
        members={members}
        meId={meId}
        disabled={isAnu && assistant.thinking}
        allowFiles={!isAnu}
        placeholder={isAnu ? "Ask Orty about leads, quotations, or how to do something" : conv.kind === "direct" && peer?.active === false ? "This account is deactivated" : "Type a message"}
      />
      )}
    </div>
  )
}

function AnuWelcome({ name, onAsk, disabled }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-10 text-center">
      <img src={ANU_PHOTO} alt="Orty" className="h-20 w-20 rounded-full object-cover" />
      <h3 className="mt-4 text-lg font-semibold tracking-tight text-foreground">Namaste {name}, I'm Orty</h3>
      <p className="mt-1.5 text-[13px] text-muted-foreground">
        I read the Ortex database and answer straight from it: today's to-dos, who is in, your team's daily update, leads, quotations, customers, products and sales. I can also pass a message to another team, and explain how to use the console.
      </p>
      <div className="mt-5 grid w-full gap-2 sm:grid-cols-2">
        {ANU_SUGGESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={disabled}
            onClick={() => onAsk(q)}
            className="flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-3 text-left text-[13px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4 flex-none text-primary" /> {q}
          </button>
        ))}
      </div>
    </div>
  )
}

function AnuThinking({ steps }) {
  return (
    <div className="mt-3 flex items-end gap-2">
      <div className="rounded-2xl rounded-bl-md border border-border bg-card px-3.5 py-2.5">
        <div className="flex items-center gap-1" aria-label="Orty is thinking">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-primary/60" style={{ animationDelay: `${i * 150}ms` }} />
          ))}
        </div>
        {steps.map((s, i) => (
          <p key={i} className="mt-1.5 text-xs text-muted-foreground animate-row-in">{s}</p>
        ))}
      </div>
    </div>
  )
}

function ThreadSkeleton() {
  return (
    <div className="space-y-3 py-4">
      {[["w-2/5", false], ["w-1/3", true], ["w-1/2", false], ["w-1/4", true]].map(([w, mine], i) => (
        <div key={i} className={cn("flex", mine ? "justify-end" : "justify-start")}>
          <span className={cn("block h-10 animate-pulse rounded-2xl", w, mine ? "bg-primary/15" : "bg-card")} />
        </div>
      ))}
    </div>
  )
}
