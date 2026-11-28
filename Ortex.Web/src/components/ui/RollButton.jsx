import { Link } from "react-router-dom"
import { ArrowRight } from "./Icons"

/**
 * Every labelled button on the site: the onething.design hover. The label sits
 * in a one-line window as two stacked copies and rolls up on hover, while the
 * arrow (when there is one) leaves to the right as a fresh one slides in from
 * the left. Hover and keyboard focus play the same animation; a disabled
 * button and reduced motion skip it (see `.roll-btn` in index.css).
 *
 * It renders what the call site needs, so no markup or behaviour changes:
 *   to="/path"       a router Link
 *   href="https://"  a plain <a> (external, WhatsApp, a full page load)
 *   neither          a <button> (type="button" unless you pass one)
 * `iconLeft` / `iconRight` are static (a WhatsApp mark, a spinner, a badge);
 * only the label and the arrow move. `short` is an optional shorter label for
 * phones (below `sm`).
 *
 * The second copy of the label is drawn by CSS (::after reads `data-label`),
 * not written as text, so a crawler reads the link once ("Get a Quote", never
 * "Get a QuoteGet a Quote"). `children` must be a plain string for that reason.
 */
function Label({ text }) {
  return (
    <span className="roll-btn__label">
      <span className="roll-btn__text" data-label={text}>
        {text}
      </span>
    </span>
  )
}

export default function RollButton({
  to,
  href,
  children,
  short,
  arrow = false,
  iconLeft = null,
  iconRight = null,
  className = "",
  type,
  ...rest
}) {
  const cls = `roll-btn ${className}`
  const inner = (
    <>
      {iconLeft}
      {short ? (
        <>
          <span className="sm:hidden">
            <Label text={short} />
          </span>
          <span className="hidden sm:inline-block">
            <Label text={children} />
          </span>
        </>
      ) : (
        <Label text={children} />
      )}
      {arrow && (
        <span className="roll-btn__arrow" aria-hidden="true">
          <span className="roll-btn__track">
            <ArrowRight size={18} />
            <ArrowRight size={18} />
          </span>
        </span>
      )}
      {iconRight}
    </>
  )
  if (to) {
    return (
      <Link to={to} className={cls} {...rest}>
        {inner}
      </Link>
    )
  }
  if (href) {
    return (
      <a href={href} className={cls} {...rest}>
        {inner}
      </a>
    )
  }
  return (
    <button type={type ?? "button"} className={cls} {...rest}>
      {inner}
    </button>
  )
}
