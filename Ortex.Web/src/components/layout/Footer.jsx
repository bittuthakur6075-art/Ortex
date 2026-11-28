import { useEffect, useState } from "react"
import { Link, useLocation } from "react-router-dom"
import RollText from "../ui/RollText"
import WhatsAppIcon from "../ui/WhatsAppIcon"
import { CONTACT, ADDRESS_LINE, INSTAGRAM_URL, whatsappLink } from "../../constants/site"
import { useCatalog } from "../../lib/catalog"
import "./Footer.css"

// Fixed at build time (vite.config.js), identical in the SSR and client bundles.
// oxlint-disable-next-line no-undef
const BUILD_YEAR = __BUILD_YEAR__

// Footer-only short form of a category name, so each link fits on one line.
// The real name (from the console) is still used on pages and in the sitemap.
const shortName = (name) =>
  name
    .replace(/^Custom\s+/i, "")
    .replace(/\s+and\s+/gi, " & ")
    .replace(/\s+(Products|Services)$/i, "")
    .replace(/\s+for Schools$/i, "")

export default function Footer() {
  // The build year on the server and in the first client render, so hydration
  // matches; the visitor's own year after mount (a December build is read in
  // January).
  const [year, setYear] = useState(BUILD_YEAR)
  useEffect(() => setYear(new Date().getFullYear()), [])
  const { pathname } = useLocation()
  const onHome = pathname === "/"
  const sec = (id) => (onHome ? `#${id}` : `/#${id}`)
  // Every page links to every category from here, so a crawler reaches each
  // category page (and through it each product page) in one hop from anywhere.
  const { categories } = useCatalog()

  const TRUST_BADGES = [
    { label: "Quality assured" },
    { label: "Secure orders" },
    { label: "PAN India delivery" },
    { label: "Worldwide export" },
  ]

  return (
    <footer className="lp-footer">
      <div className="lp-wrap">
        
        {/* Top: Logo left, tagline on the opposite edge */}
        <div className="lp-footer-top">
          <Link to="/" className="lp-footer-logo" aria-label="Ortex Industries home">
            <img src="/img/logo.svg" alt="Ortex Industries" className="lp-footer-logo-img" />
          </Link>
          <p className="lp-footer-tagline">Manufactured for your brand</p>
        </div>

        {/* Rule divider */}
        <div className="lp-footer-rule" />

        {/* Main: Tagline / Follow on Left, Columns on Right */}
        <div className="lp-footer-main">
          
          <div className="lp-footer-lead">
            <div className="lp-footer-cgroup">
              <p className="lp-footer-clabel">Contact us</p>
              <a className="lp-footer-email" href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
              <span className="lp-footer-phones">
                <a href={`tel:${CONTACT.phonePrimary.replace(/[^\d+]/g, "")}`}>{CONTACT.phonePrimary}</a>
                <span aria-hidden="true">·</span>
                <a href={`tel:${CONTACT.phoneSecondary.replace(/[^\d+]/g, "")}`}>{CONTACT.phoneSecondary}</a>
              </span>
              <address className="lp-footer-address not-italic">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Ortex Industries, ${ADDRESS_LINE}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {ADDRESS_LINE}
                </a>
              </address>
            </div>

            <div className="lp-footer-cgroup lp-footer-cgroup--row">
              <p className="lp-footer-clabel">Chat with us</p>
              <a
                className="lp-footer-whatsapp"
                href={whatsappLink()}
                target="_blank"
                rel="noopener noreferrer"
              >
                <WhatsAppIcon className="lp-footer-whatsapp-icon" />
                <span>Message Us on WhatsApp</span>
              </a>
            </div>
            <div className="lp-footer-cgroup lp-footer-cgroup--row">
              <p className="lp-footer-clabel">Follow us</p>
              <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer me">
                @ortex_industries on Instagram
              </a>
            </div>
          </div>

          <div className="lp-footer-cols">

            {/* Column 0: Products, one link per live category */}
            <div className="lp-footer-col">
              <p className="lp-footer-colhead">Products</p>
              <ul>
                {categories.map((c) => (
                  <li key={c.slug}><Link to={`/products/${c.slug}`}><RollText text={shortName(c.name)} /></Link></li>
                ))}
              </ul>
            </div>

            {/* Column 1: What we make */}
            <div className="lp-footer-col">
              <p className="lp-footer-colhead">What we make</p>
              <ul>
                <li><Link to="/products"><RollText text="Products & services" /></Link></li>
                <li><Link to="/industries"><RollText text="Industries we serve" /></Link></li>
                <li><Link to="/oem"><RollText text="OEM & white label" /></Link></li>
                <li><Link to="/work"><RollText text="Our work" /></Link></li>
                <li><Link to="/quote"><RollText text="Get a custom quote" /></Link></li>
                <li><Link to="/contact"><RollText text="Talk to our team" /></Link></li>
              </ul>
            </div>

            {/* Column 2: Company */}
            <div className="lp-footer-col">
              <p className="lp-footer-colhead">Company</p>
              <ul>
                <li><Link to="/"><RollText text="Home" /></Link></li>
                <li><Link to="/about"><RollText text="About Ortex" /></Link></li>
                <li><Link to="/faq"><RollText text="FAQs" /></Link></li>
                <li><Link to="/contact"><RollText text="Contact us" /></Link></li>
                <li><Link to="/quote"><RollText text="Request a quote" /></Link></li>
              </ul>
            </div>

            {/* Column 3: Legal */}
            <div className="lp-footer-col">
              <p className="lp-footer-colhead">Legal</p>
              <ul>
                <li><Link to="/privacy"><RollText text="Privacy policy" /></Link></li>
                <li><Link to="/terms"><RollText text="Terms of service" /></Link></li>
                <li><Link to="/cookies"><RollText text="Cookie policy" /></Link></li>
                <li><Link to="/acceptable-use"><RollText text="Acceptable use" /></Link></li>
              </ul>
            </div>

          </div>
        </div>

        {/* Rule divider */}
        <div className="lp-footer-rule" />

        {/* Bottom: Copyright & trust badges */}
        <div className="lp-footer-bot">
          <span className="lp-footer-copy">
            Copyright &copy; {year} <span className="lp-footer-co">Ortex Industries</span>. All Rights Reserved.
          </span>
          <div className="lp-footer-trust">
            {TRUST_BADGES.map((b) => (
              <span className="lp-footer-trust-badge" key={b.label}>
                {b.label}
              </span>
            ))}
          </div>
        </div>

      </div>
    </footer>
  )
}
