
// Read-page building blocks shared by the category and work-photo detail
// drawers, in the same rhythm as ProductDetail: an uppercase caption over each
// block, label/value pairs, and a dashed well for "not set yet".

// A block of copy the website prints. Blank reads as the gap it is, never as
// an empty box.
export function Copy({ label, value, missing = "Not written yet" }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      {value ? (
        <p className="mt-0.5 whitespace-pre-line text-[14px] leading-relaxed text-foreground">{value}</p>
      ) : (
        <p className="mt-0.5 text-[14px] text-subtle-foreground">{missing}</p>
      )}
    </div>
  )
}
