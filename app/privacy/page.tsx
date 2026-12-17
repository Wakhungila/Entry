import DownloadPdfButton from "@/components/download-pdf-button";

export default function PrivacyPage() {
  return (
    <main className="container" style={{ padding: "2rem 1rem", maxWidth: 820 }}>
      <div className="legal-doc" style={{ background: "#fff", color: "#111", padding: "2rem", borderRadius: 12, boxShadow: "0 2px 12px rgba(0,0,0,0.08)" }}>
      <h1>Privacy policy</h1>
      <p><strong>Effective Date:</strong> December 17, 2026</p>
      <p><strong>Last Updated:</strong> December 17, 2026</p>
      <p>At Entry (&quot;we,&quot; &quot;us,&quot; or &quot;our&quot;), we respect your privacy and are committed to protecting the personal information you share with us when using Entry (the &quot;Service&quot;). This Privacy Policy explains what information we collect, how we use it, who we share it with, and your choices regarding your data.</p>

      <h2>1. Information We Collect</h2>
      <p>We collect information in three main ways: information you provide directly, information collected automatically, and information from third parties.</p>
      <h3>1.1. Information You Provide to Us</h3>
      <p>Account Data: Name, email address, phone number, and profile details. Passwords are not stored; access uses one-time codes and passkeys.</p>
      <p>Billing &amp; Transaction Data: Billing details and transaction history. Full payment card numbers are processed directly by our payment processor, Paystack, and are not stored on our servers.</p>
      <p>User Content &amp; Communications: Files, messages, preferences, and feedback you submit through the Service or to our customer support team.</p>
      <h3>1.2. Information Collected Automatically</h3>
      <p>Device &amp; Technical Data: IP address, browser type, operating system, device model, unique device identifiers, and language settings.</p>
      <p>Usage Data: Pages viewed, features used, timestamps, clickstream data, and crash/error logs.</p>
      <p>Cookies &amp; Tracking Technologies: We use cookies, local storage, and similar technologies to maintain sessions, remember preferences, and analyze Service performance.</p>
      <h3>1.3. Information from Third Parties</h3>
      <p>If you choose to sign in via a third-party provider (e.g., Google, Apple), we receive basic profile details permitted by your privacy settings with that provider (such as your name and verified email address).</p>

      <h2>2. How We Use Your Information</h2>
      <p>We use the information we collect to provide and maintain the Service, create and manage your account, process transactions, and deliver core app features; improve and personalize the Service; communicate with you, including transactional notices and, where you opt in, marketing; and ensure security and compliance.</p>

      <h2>3. How We Share Your Information</h2>
      <p>We do not sell your personal information to third parties. We only share your data with service providers (sub-processors) such as cloud hosting, analytics, email delivery (Sendy), SMS delivery (MobileSasa), and payment processing (Paystack), bound by strict confidentiality agreements; when required to comply with a subpoena, court order, legal process, or government request; or in connection with a merger, acquisition, financing, or sale of assets, with notice to you.</p>

      <h2>4. Cookies &amp; Tracking Choices</h2>
      <p>You can control or disable cookies through your browser settings. Disabling essential cookies may prevent certain features (such as staying logged in) from functioning. Essential cookies are required for authentication, security, and session management. Functional cookies remember UI preferences such as dark mode and language. Analytics cookies measure traffic and improve app performance.</p>

      <h2>5. Data Retention</h2>
      <p>We retain your personal information only for as long as necessary to fulfill the purposes outlined in this Privacy Policy, unless a longer retention period is required or permitted by law. When your account is deleted, we permanently erase or anonymize your personal data within 30 to 90 days, except for encrypted backups which are automatically purged on a rolling cycle.</p>

      <h2>6. Children&apos;s Privacy</h2>
      <p>The Service is not intended for individuals under the age of 18. We do not knowingly collect personal information from children. If we learn that we have inadvertently collected data from a child without parental consent, we will delete it promptly.</p>

      <h2>7. Your Privacy Rights</h2>
      <p>Depending on your location, you may have the right to access and receive a copy of the personal data we hold about you; correct inaccurate or incomplete personal information; request deletion of your personal data; or opt out of marketing emails at any time via the unsubscribe link. To exercise these rights, contact privacy@entry.app. For more details, review our Data Protection policy.</p>

      <h2>8. Changes to This Privacy Policy</h2>
      <p>We may update this Privacy Policy periodically. We will post revisions on this page and update the Last Updated date. If changes are significant, we will provide prominent notice such as an email or in-app banner.</p>

      <h2>9. Contact Us</h2>
      <p>If you have questions or concerns about this Privacy Policy, please reach out to us at:</p>
      <p>Email: privacy@entry.app</p>
      <p>Address: Entry, Nairobi, Kenya</p>
      <DownloadPdfButton />
      </div>
    </main>
  );
}
