import { useState } from "react"
import { toast } from "sonner"
import { KeyRound } from "../ui/Icons"
import { Button, Input, LinkButton } from "../ui/Ui"
import { login, changePassword, currentEmail, logout } from "../../lib/auth"
import { refreshProfile } from "../../hooks/useProfile"

// Shown in place of every page while profiles.must_change_password is set (0088):
// an Admin chose the password this person signed in with, so they pick their own
// before using the console.
export default function ChoosePassword() {
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirm, setConfirm] = useState("")
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    if (next.length < 8) return toast.error("Your new password must be at least 8 characters")
    if (next === current) return toast.error("Choose a password different from the one you were given")
    if (next !== confirm) return toast.error("The two new passwords do not match")
    setBusy(true)
    const check = await login(currentEmail() || "", current)
    if (check.error) {
      setBusy(false)
      return toast.error("The password you were given is not correct")
    }
    const res = await changePassword(next)
    setBusy(false)
    if (res?.error) return toast.error(res.error)
    toast.success("Password set. You can use the console now.")
    refreshProfile()
  }

  return (
    <section className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <form onSubmit={submit} className="grid w-full max-w-sm gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-md bg-muted text-muted-foreground">
          <KeyRound className="h-5 w-5" />
        </span>
        <h1 className="text-title font-semibold text-foreground">Choose your own password</h1>
        <p className="text-ui text-muted-foreground">
          The password you signed in with was set by someone else. Pick one only you know, then carry on.
        </p>
        <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Password you were given" autoComplete="current-password" />
        <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="New password (8 or more characters)" autoComplete="new-password" />
        <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm new password" autoComplete="new-password" />
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Set password"}
        </Button>
        <LinkButton tone="muted" underline="always" onClick={() => logout()} className="justify-self-start text-ui font-normal">
          Sign out
        </LinkButton>
      </form>
    </section>
  )
}
