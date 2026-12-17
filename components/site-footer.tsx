import Link from "next/link";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <Link href="/" className="brand" aria-label="Entry home">
              entry<span className="brand-dot">.</span>
            </Link>
            <p>Good nights, well planned. Independent events, honest fees, and a door list that actually works.</p>
          </div>
          <div className="footer-cols">
            <div className="footer-col">
              <h4>Discover</h4>
              <Link href="/#events">All events</Link>
              <Link href="/#events">Music</Link>
              <Link href="/#events">Food &amp; Drink</Link>
              <Link href="/#events">Arts &amp; Culture</Link>
            </div>
            <div className="footer-col">
              <h4>Your account</h4>
              <Link href="/tickets">Tickets</Link>
              <Link href="/organize">Organizer studio</Link>
              <Link href="/organize/new">Create an event</Link>
            </div>
            <div className="footer-col">
              <h4>Legal</h4>
              <Link href="/terms">Terms &amp; conditions</Link>
              <Link href="/privacy">Privacy policy</Link>
              <Link href="/data-protection">Data protection</Link>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 Entry. Built for good gatherings.</span>
          <span>No real charges are made in this demo.</span>
        </div>
      </div>
    </footer>
  );
}
